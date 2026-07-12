from collections import defaultdict
from contextlib import asynccontextmanager
from decimal import Decimal

from fastapi import Depends, FastAPI, HTTPException, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.config import get_settings
from app.database import Base, engine, get_db
from app.models import Customer, Order, OrderItem, Product
from app.schemas import (
    CustomerCreate, CustomerRead, CustomerUpdate, DashboardSummary, OrderCreate,
    OrderRead, ProductCreate, ProductRead, ProductUpdate,
)

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="StockPilot API",
    version="1.0.0",
    description="Inventory and order management API",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def not_found(resource: str) -> HTTPException:
    return HTTPException(status_code=404, detail=f"{resource} not found")


def conflict(message: str) -> HTTPException:
    return HTTPException(status_code=409, detail=message)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/dashboard", response_model=DashboardSummary)
def dashboard(db: Session = Depends(get_db)) -> DashboardSummary:
    product_count = db.scalar(select(func.count()).select_from(Product)) or 0
    customer_count = db.scalar(select(func.count()).select_from(Customer)) or 0
    order_count = db.scalar(select(func.count()).select_from(Order)) or 0
    low_stock_count = db.scalar(select(func.count()).select_from(Product).where(Product.stock_quantity < 10)) or 0
    inventory_value = db.scalar(select(func.coalesce(func.sum(Product.unit_price * Product.stock_quantity), 0))) or Decimal("0")
    return DashboardSummary(product_count=product_count, customer_count=customer_count, order_count=order_count,
                            low_stock_count=low_stock_count, inventory_value=inventory_value)


@app.get("/api/products", response_model=list[ProductRead])
def list_products(db: Session = Depends(get_db)) -> list[Product]:
    return list(db.scalars(select(Product).order_by(Product.created_at.desc())))


@app.post("/api/products", response_model=ProductRead, status_code=status.HTTP_201_CREATED)
def create_product(payload: ProductCreate, db: Session = Depends(get_db)) -> Product:
    product = Product(**payload.model_dump())
    db.add(product)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("A product with this SKU already exists")
    db.refresh(product)
    return product


@app.put("/api/products/{product_id}", response_model=ProductRead)
def update_product(product_id: int, payload: ProductUpdate, db: Session = Depends(get_db)) -> Product:
    product = db.get(Product, product_id)
    if not product:
        raise not_found("Product")
    for key, value in payload.model_dump().items():
        setattr(product, key, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("A product with this SKU already exists")
    db.refresh(product)
    return product


@app.delete("/api/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(product_id: int, db: Session = Depends(get_db)) -> Response:
    product = db.get(Product, product_id)
    if not product:
        raise not_found("Product")
    if db.scalar(select(func.count()).select_from(OrderItem).where(OrderItem.product_id == product_id)):
        raise conflict("Products that appear in orders cannot be deleted")
    db.delete(product)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/api/customers", response_model=list[CustomerRead])
def list_customers(db: Session = Depends(get_db)) -> list[Customer]:
    return list(db.scalars(select(Customer).order_by(Customer.created_at.desc())))


@app.post("/api/customers", response_model=CustomerRead, status_code=status.HTTP_201_CREATED)
def create_customer(payload: CustomerCreate, db: Session = Depends(get_db)) -> Customer:
    customer = Customer(**payload.model_dump())
    db.add(customer)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("A customer with this email already exists")
    db.refresh(customer)
    return customer


@app.put("/api/customers/{customer_id}", response_model=CustomerRead)
def update_customer(customer_id: int, payload: CustomerUpdate, db: Session = Depends(get_db)) -> Customer:
    customer = db.get(Customer, customer_id)
    if not customer:
        raise not_found("Customer")
    for key, value in payload.model_dump().items():
        setattr(customer, key, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("A customer with this email already exists")
    db.refresh(customer)
    return customer


@app.delete("/api/customers/{customer_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_customer(customer_id: int, db: Session = Depends(get_db)) -> Response:
    customer = db.get(Customer, customer_id)
    if not customer:
        raise not_found("Customer")
    if db.scalar(select(func.count()).select_from(Order).where(Order.customer_id == customer_id)):
        raise conflict("Customers with orders cannot be deleted")
    db.delete(customer)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def order_query():
    return select(Order).options(
        joinedload(Order.customer), joinedload(Order.items).joinedload(OrderItem.product)
    )


@app.get("/api/orders", response_model=list[OrderRead])
def list_orders(db: Session = Depends(get_db)) -> list[Order]:
    return list(db.scalars(order_query().order_by(Order.created_at.desc())).unique())


@app.post("/api/orders", response_model=OrderRead, status_code=status.HTTP_201_CREATED)
def create_order(payload: OrderCreate, db: Session = Depends(get_db)) -> Order:
    """Create an order atomically and decrement locked stock rows."""
    if not db.get(Customer, payload.customer_id):
        raise not_found("Customer")

    requested: dict[int, int] = defaultdict(int)
    for item in payload.items:
        requested[item.product_id] += item.quantity

    products = list(db.scalars(select(Product).where(Product.id.in_(requested)).with_for_update()))
    by_id = {product.id: product for product in products}
    missing = set(requested) - set(by_id)
    if missing:
        raise HTTPException(status_code=422, detail=f"Unknown product IDs: {sorted(missing)}")
    for product_id, quantity in requested.items():
        if by_id[product_id].stock_quantity < quantity:
            raise HTTPException(status_code=422, detail=f"Insufficient stock for {by_id[product_id].name}")

    order = Order(customer_id=payload.customer_id, status="placed", total_amount=Decimal("0"))
    db.add(order)
    total = Decimal("0")
    for product_id, quantity in requested.items():
        product = by_id[product_id]
        product.stock_quantity -= quantity
        db.add(OrderItem(order=order, product_id=product_id, quantity=quantity, unit_price=product.unit_price))
        total += product.unit_price * quantity
    order.total_amount = total
    db.commit()
    return db.scalar(order_query().where(Order.id == order.id))
