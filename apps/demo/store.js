/* global location, document, sessionStorage, performance, console, fetch, URLSearchParams */
const patched = new URLSearchParams(location.search).get('fixed') === '1'
const details = document.getElementById('details')
const qty = document.getElementById('qty')
let count = Number(sessionStorage.getItem('count'))
if (!Number.isInteger(count) || count < 0 || count > 9) count = 0
const money = (amount) => '$' + (amount * 249).toFixed(2)
const screens = {
  visit: () => `<p class="kicker">01 &nbsp; / &nbsp; Wireless audio</p>
 <h1>Orbit One</h1><p class="price">$249.00</p>
 <p class="copy">Quiet the city. Hear every detail with adaptive noise cancellation and 40 hours of wireless listening.</p>
 <div class="spec"><span>Finish</span><span>Graphite</span></div>
 <button class="primary" id="add">Add to cart</button>
 <p class="note">${count ? 'In your cart · ' + count : 'Free shipping and returns'}</p>`,
  cart: () => `<p class="kicker">01 &nbsp; / &nbsp; Your selection</p><h1>Cart</h1>
 <p class="copy">${count ? 'Orbit One · Graphite' : 'Your cart is empty.'}</p>
 <div class="spec"><span>Quantity</span><span>${count}</span></div>
 <div class="spec"><span>Subtotal</span><strong>${money(count)}</strong></div>
 <button class="primary" id="checkout" ${count ? '' : 'disabled'}>Checkout</button>
 <button class="link" id="browse">Continue shopping</button>`,
  checkout: () => `<p class="kicker">02 &nbsp; / &nbsp; Review</p><h1>Checkout</h1>
 <p class="copy">Orbit One · Graphite &nbsp; × ${count}</p>
 <div class="spec"><span>Shipping</span><span>Free</span></div>
 <div class="spec"><span>Total</span><strong>${money(count)}</strong></div>
 <button class="primary" id="submit">Place order</button>
 <p class="note" id="result" role="status">Demo checkout · No payment required</p>`,
  confirm: () => `<p class="kicker">03 &nbsp; / &nbsp; Receipt</p><h1>Order confirmed</h1>
 <p class="copy">Thank you for shopping with Orbit.</p>
 <div class="spec"><span>Receipt</span><strong id="receipt">ORBIT-001</strong></div>
 <button id="browse" class="primary">Back to store</button>`,
}
function show(stage) {
  sessionStorage.setItem('count', String(count))
  sessionStorage.setItem('stage', stage)
  qty.textContent = String(count)
  details.dataset.stage = stage
  details.innerHTML = screens[stage]()
  document.getElementById('add')?.addEventListener('click', () => {
    count = Math.min(count + 1, 9)
    show('visit')
  })
  document.getElementById('checkout')?.addEventListener('click', () => show('checkout'))
  document.getElementById('browse')?.addEventListener('click', () => show('visit'))
  document.getElementById('submit')?.addEventListener('click', place)
}
async function place(event) {
  const button = event.currentTarget
  button.disabled = true
  const result = document.getElementById('result')
  result.textContent = 'Placing order…'
  try {
    // The two builds differ only in the request field. The API expects sku.
    const order = patched
      ? { sku: 'orbit-01', quantity: count }
      : { product: 'orbit-01', quantity: count }
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order),
    })
    const body = await response.json()
    if (
      response.status === 201 &&
      body.receipt === 'ORBIT-001' &&
      body.currency === 'USD' &&
      body.totalCents === 24900 * count
    ) {
      count = 0
      show('confirm')
      return
    }
    console.error('Order API rejected checkout')
    result.textContent = 'Order failed · ' + response.status + ' · Check item details'
  } catch {
    console.error('Order API unavailable')
    result.textContent = 'Connection unavailable · Try again'
  }
  result.className = 'note error'
  button.disabled = false
}
document.getElementById('home').onclick = () => show('visit')
document.getElementById('cart').onclick = () => show('cart')
const saved =
  performance.getEntriesByType('navigation')[0].type === 'reload' && sessionStorage.getItem('stage')
show(saved && Object.hasOwn(screens, saved) ? saved : 'visit')
