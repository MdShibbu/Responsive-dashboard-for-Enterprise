import os

os.environ["DATABASE_URL"] = "sqlite:///./test_inventory.db"

from fastapi.testclient import TestClient

from app.config import Settings
from app.database import Base, engine
from app.main import app


def setup_function():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)


def test_order_reduces_stock_and_returns_total():
    with TestClient(app) as client:
        customer = client.post("/api/customers", json={"name": "Ada Lovelace", "email": "ada@example.com"}).json()
        product = client.post("/api/products", json={"sku": "MOUSE-1", "name": "Mouse", "unit_price": "25.50", "stock_quantity": 4}).json()
        response = client.post("/api/orders", json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 3}]})
        assert response.status_code == 201
        assert float(response.json()["total_amount"]) == 76.5
        assert client.get("/api/products").json()[0]["stock_quantity"] == 1


def test_order_is_rejected_when_stock_is_insufficient():
    with TestClient(app) as client:
        customer = client.post("/api/customers", json={"name": "Grace Hopper", "email": "grace@example.com"}).json()
        product = client.post("/api/products", json={"sku": "KEY-1", "name": "Keyboard", "unit_price": "50.00", "stock_quantity": 1}).json()
        response = client.post("/api/orders", json={"customer_id": customer["id"], "items": [{"product_id": product["id"], "quantity": 2}]})
        assert response.status_code == 422
        assert "Insufficient stock" in response.json()["detail"]
        assert client.get("/api/products").json()[0]["stock_quantity"] == 1


def test_sku_and_email_must_be_unique():
    with TestClient(app) as client:
        product = {"sku": "UNIQUE-1", "name": "Unique", "unit_price": "10.00", "stock_quantity": 1}
        assert client.post("/api/products", json=product).status_code == 201
        assert client.post("/api/products", json=product).status_code == 409
        customer = {"name": "Linus", "email": "linus@example.com"}
        assert client.post("/api/customers", json=customer).status_code == 201
        assert client.post("/api/customers", json=customer).status_code == 409


def test_managed_postgres_connection_urls_are_supported():
    settings = Settings(database_url="postgresql://user:pass@host:5432/inventory")
    assert settings.database_url == "postgresql+psycopg://user:pass@host:5432/inventory"
