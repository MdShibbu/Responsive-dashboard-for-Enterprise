import React, { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

async function api(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  })
  if (response.status === 204) return null
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.detail || 'Something went wrong')
  return body
}

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

function Icon({ children }) { return <span className="icon" aria-hidden="true">{children}</span> }

function FormField({ label, children }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

function ProductForm({ onSaved, product, onCancel }) {
  const [saving, setSaving] = React.useState(false)
  const submit = async (event) => {
    event.preventDefault(); setSaving(true)
    const data = Object.fromEntries(new FormData(event.currentTarget))
    try {
      await api(product ? `/api/products/${product.id}` : '/api/products', {
        method: product ? 'PUT' : 'POST', body: JSON.stringify({ ...data, unit_price: Number(data.unit_price), stock_quantity: Number(data.stock_quantity) }),
      }); onSaved('Product saved successfully')
    } catch (error) { onSaved(error.message, true) } finally { setSaving(false) }
  }
  return <form className="form-card" onSubmit={submit}>
    <div className="form-header"><div><p className="eyebrow">{product ? 'Update catalog item' : 'Add to catalog'}</p><h2>{product ? 'Edit product' : 'New product'}</h2></div>{onCancel && <button type="button" className="button ghost" onClick={onCancel}>Cancel</button>}</div>
    <div className="form-grid">
      <FormField label="Product name"><input required name="name" defaultValue={product?.name} placeholder="Wireless keyboard" /></FormField>
      <FormField label="SKU"><input required name="sku" pattern="[A-Za-z0-9_-]+" defaultValue={product?.sku} placeholder="KEY-001" /></FormField>
      <FormField label="Unit price"><input required name="unit_price" min="0" step="0.01" type="number" defaultValue={product?.unit_price} placeholder="49.99" /></FormField>
      <FormField label="Stock quantity"><input required name="stock_quantity" min="0" type="number" defaultValue={product?.stock_quantity} placeholder="100" /></FormField>
      <FormField label="Description"><textarea name="description" defaultValue={product?.description || ''} placeholder="Short product description" /></FormField>
    </div>
    <button className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Save product'}</button>
  </form>
}

function CustomerForm({ onSaved, customer, onCancel }) {
  const [saving, setSaving] = React.useState(false)
  const submit = async (event) => {
    event.preventDefault(); setSaving(true)
    const data = Object.fromEntries(new FormData(event.currentTarget))
    try { await api(customer ? `/api/customers/${customer.id}` : '/api/customers', { method: customer ? 'PUT' : 'POST', body: JSON.stringify(data) }); onSaved('Customer saved successfully') }
    catch (error) { onSaved(error.message, true) } finally { setSaving(false) }
  }
  return <form className="form-card" onSubmit={submit}>
    <div className="form-header"><div><p className="eyebrow">{customer ? 'Update customer' : 'Add a customer'}</p><h2>{customer ? 'Edit customer' : 'New customer'}</h2></div>{onCancel && <button type="button" className="button ghost" onClick={onCancel}>Cancel</button>}</div>
    <div className="form-grid"><FormField label="Full name"><input required name="name" defaultValue={customer?.name} /></FormField><FormField label="Email"><input required type="email" name="email" defaultValue={customer?.email} /></FormField><FormField label="Phone"><input name="phone" defaultValue={customer?.phone || ''} /></FormField><FormField label="Address"><textarea name="address" defaultValue={customer?.address || ''} /></FormField></div>
    <button className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Save customer'}</button>
  </form>
}

function OrderForm({ customers, products, onSaved }) {
  const [items, setItems] = React.useState([{ product_id: '', quantity: 1 }]); const [saving, setSaving] = React.useState(false)
  const updateItem = (index, key, value) => setItems(items.map((item, i) => i === index ? { ...item, [key]: value } : item))
  const submit = async (event) => {
    event.preventDefault(); setSaving(true)
    try {
      await api('/api/orders', { method: 'POST', body: JSON.stringify({ customer_id: Number(new FormData(event.currentTarget).get('customer_id')), items: items.map(i => ({ product_id: Number(i.product_id), quantity: Number(i.quantity) })) }) })
      onSaved('Order placed and stock updated'); setItems([{ product_id: '', quantity: 1 }])
    } catch (error) { onSaved(error.message, true) } finally { setSaving(false) }
  }
  const selectedTotal = items.reduce((sum, item) => sum + (products.find(p => p.id === Number(item.product_id))?.unit_price || 0) * item.quantity, 0)
  return <form className="form-card" onSubmit={submit}>
    <div className="form-header"><div><p className="eyebrow">Automatic stock validation</p><h2>Place new order</h2></div></div>
    <FormField label="Customer"><select required name="customer_id" defaultValue=""><option value="" disabled>Select a customer</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name} — {c.email}</option>)}</select></FormField>
    <div className="line-items">{items.map((item, index) => <div className="line-item" key={index}><FormField label="Product"><select required value={item.product_id} onChange={e => updateItem(index, 'product_id', e.target.value)}><option value="" disabled>Select a product</option>{products.map(p => <option key={p.id} value={p.id} disabled={p.stock_quantity === 0}>{p.name} ({p.stock_quantity} in stock)</option>)}</select></FormField><FormField label="Quantity"><input required min="1" type="number" value={item.quantity} onChange={e => updateItem(index, 'quantity', e.target.value)} /></FormField>{items.length > 1 && <button type="button" className="icon-button" aria-label="Remove item" onClick={() => setItems(items.filter((_, i) => i !== index))}>×</button>}</div>)}</div>
    <div className="form-actions"><button type="button" className="button secondary" onClick={() => setItems([...items, { product_id: '', quantity: 1 }])}>+ Add item</button><strong>Order total: {currency.format(selectedTotal)}</strong><button className="button primary" disabled={saving || !customers.length || !products.length}>{saving ? 'Placing…' : 'Place order'}</button></div>
  </form>
}

function DataTable({ type, data, onEdit, onDelete }) {
  if (!data.length) return <div className="empty"><Icon>◌</Icon><h3>No {type} yet</h3><p>Create your first {type.slice(0, -1)} to get started.</p></div>
  if (type === 'products') return <div className="table-wrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Price</th><th>Stock</th><th></th></tr></thead><tbody>{data.map(p => <tr key={p.id}><td><strong>{p.name}</strong><small>{p.description || '—'}</small></td><td><code>{p.sku}</code></td><td>{currency.format(p.unit_price)}</td><td><span className={`badge ${p.stock_quantity < 10 ? 'warning' : 'success'}`}>{p.stock_quantity} units</span></td><td className="row-actions"><button onClick={() => onEdit(p)}>Edit</button><button className="danger" onClick={() => onDelete(p)}>Delete</button></td></tr>)}</tbody></table></div>
  if (type === 'customers') return <div className="table-wrap"><table><thead><tr><th>Customer</th><th>Email</th><th>Phone</th><th></th></tr></thead><tbody>{data.map(c => <tr key={c.id}><td><strong>{c.name}</strong><small>{c.address || '—'}</small></td><td>{c.email}</td><td>{c.phone || '—'}</td><td className="row-actions"><button onClick={() => onEdit(c)}>Edit</button><button className="danger" onClick={() => onDelete(c)}>Delete</button></td></tr>)}</tbody></table></div>
  return <div className="table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Placed</th></tr></thead><tbody>{data.map(o => <tr key={o.id}><td><strong>#{String(o.id).padStart(4, '0')}</strong><small><span className="badge success">{o.status}</span></small></td><td>{o.customer.name}<small>{o.customer.email}</small></td><td>{o.items.map(i => `${i.product.name} × ${i.quantity}`).join(', ')}</td><td>{currency.format(o.total_amount)}</td><td>{new Date(o.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>
}

function App() {
  const [view, setView] = React.useState('dashboard'); const [products, setProducts] = React.useState([]); const [customers, setCustomers] = React.useState([]); const [orders, setOrders] = React.useState([]); const [summary, setSummary] = React.useState(null); const [notice, setNotice] = React.useState(null); const [editing, setEditing] = React.useState(null); const [loading, setLoading] = React.useState(true)
  const refresh = async () => { setLoading(true); try { const [p, c, o, d] = await Promise.all([api('/api/products'), api('/api/customers'), api('/api/orders'), api('/api/dashboard')]); setProducts(p); setCustomers(c); setOrders(o); setSummary(d) } catch (e) { setNotice({ message: `Unable to reach API: ${e.message}`, error: true }) } finally { setLoading(false) } }
  React.useEffect(() => { refresh() }, [])
  const saved = (message, error = false) => { setNotice({ message, error }); if (!error) { setEditing(null); refresh() } }
  const remove = async (type, item) => { if (!window.confirm(`Delete ${item.name}?`)) return; try { await api(`/api/${type}/${item.id}`, { method: 'DELETE' }); saved('Deleted successfully') } catch (e) { saved(e.message, true) } }
  const nav = [['dashboard', 'Overview'], ['products', 'Products'], ['customers', 'Customers'], ['orders', 'Orders']]
  const title = { dashboard: 'Overview', products: 'Products', customers: 'Customers', orders: 'Orders' }[view]
  return <div className="app-shell"><aside><div className="brand"><span>✦</span> StockPilot</div><p className="brand-caption">Inventory workspace</p><nav>{nav.map(([key, label]) => <button key={key} className={view === key ? 'active' : ''} onClick={() => { setView(key); setEditing(null) }}><Icon>{key === 'dashboard' ? '⌂' : key === 'products' ? '□' : key === 'customers' ? '♙' : '▣'}</Icon>{label}</button>)}</nav><div className="sidebar-note"><span>●</span> System operational</div></aside><main><header><div><p className="eyebrow">Operations center</p><h1>{title}</h1></div><button className="button secondary" onClick={refresh}>↻ Refresh</button></header>{notice && <div className={`notice ${notice.error ? 'error' : ''}`}><span>{notice.error ? '!' : '✓'}</span>{notice.message}<button onClick={() => setNotice(null)}>×</button></div>}
    {loading ? <div className="loading">Loading workspace…</div> : <>{view === 'dashboard' && <><section className="metrics"><Metric label="Products" value={summary?.product_count || 0} icon="□" tone="blue"/><Metric label="Customers" value={summary?.customer_count || 0} icon="♙" tone="purple"/><Metric label="Orders placed" value={summary?.order_count || 0} icon="▣" tone="green"/><Metric label="Low stock" value={summary?.low_stock_count || 0} icon="!" tone="orange"/></section><section className="dashboard-grid"><div className="panel"><div className="panel-title"><div><p className="eyebrow">Current catalog</p><h2>Low stock watchlist</h2></div><button className="text-button" onClick={() => setView('products')}>View products →</button></div><DataTable type="products" data={products.filter(p => p.stock_quantity < 10).slice(0, 5)} onEdit={() => {}} onDelete={() => {}} /></div><div className="panel inventory-value"><p className="eyebrow">Stock on hand</p><h2>{currency.format(summary?.inventory_value || 0)}</h2><p>Total inventory value across {summary?.product_count || 0} catalog products.</p><button className="button primary" onClick={() => setView('orders')}>Place an order</button></div></section></>}
      {view === 'products' && <><ProductForm product={editing} onSaved={saved} onCancel={editing ? () => setEditing(null) : null}/><section className="panel list-panel"><div className="panel-title"><div><p className="eyebrow">Catalog</p><h2>All products <span>{products.length}</span></h2></div></div><DataTable type="products" data={products} onEdit={setEditing} onDelete={p => remove('products', p)} /></section></>}
      {view === 'customers' && <><CustomerForm customer={editing} onSaved={saved} onCancel={editing ? () => setEditing(null) : null}/><section className="panel list-panel"><div className="panel-title"><div><p className="eyebrow">Customer directory</p><h2>All customers <span>{customers.length}</span></h2></div></div><DataTable type="customers" data={customers} onEdit={setEditing} onDelete={c => remove('customers', c)} /></section></>}
      {view === 'orders' && <><OrderForm customers={customers} products={products} onSaved={saved}/><section className="panel list-panel"><div className="panel-title"><div><p className="eyebrow">Order history</p><h2>All orders <span>{orders.length}</span></h2></div></div><DataTable type="orders" data={orders} /></section></>}</>}</main></div>
}
function Metric({ label, value, icon, tone }) { return <article className={`metric ${tone}`}><div className="metric-icon">{icon}</div><div><p>{label}</p><h2>{value}</h2></div></article> }

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)
