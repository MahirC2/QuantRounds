import { bookSide, type ExchangeSide, type RestingOrder } from '@/lib/exchange-lab'

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export function exchangePrice(cents: number) {
  return dollars.format(cents / 100)
}

export function exchangeSize(lots: number) {
  return (lots / 100).toFixed(2)
}

export function ExchangeBook({ book, peak, highlight }: {
  book: readonly RestingOrder[]
  peak: number
  highlight?: string
}) {
  function side(name: ExchangeSide) {
    const orders = bookSide(book, name)
    return <table className="exchange-side" data-side={name}>
      <caption>{name === 'buy' ? 'Bids' : 'Asks'}</caption>
      <thead><tr><th scope="col">Order</th><th scope="col">Price</th><th scope="col">BTC</th></tr></thead>
      <tbody>
        {orders.map(order => <tr key={order.id} data-highlight={highlight === order.id || undefined}>
          <th scope="row">{order.id}</th>
          <td>{exchangePrice(order.cents)}</td>
          <td><span className="exchange-depth" style={{ width: Math.min(100, 100 * order.lots / peak) + '%' }} aria-hidden="true" />
            <span>{exchangeSize(order.lots)}</span>
          </td>
        </tr>)}
        {orders.length === 0 && <tr><td colSpan={3}>No orders</td></tr>}
      </tbody>
    </table>
  }
  const bid = bookSide(book, 'buy')[0]
  const ask = bookSide(book, 'sell')[0]
  return <>
    <div className="exchange-ladders">{side('buy')}{side('sell')}</div>
    <div className="exchange-spread"><span>Spread</span><output>{bid && ask ? exchangePrice(ask.cents - bid.cents) : '—'}</output></div>
  </>
}
