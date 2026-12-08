import checkout from '../../shared/checkout.cjs'
import prices from '../../shared/prices.cjs'

export function changePrice(plan, amount) {
  if (plan.amount !== amount) plan.momence_confirmed_amount = null
  plan.amount = amount
}

export function confirmPrice(plan, checked) {
  plan.momence_confirmed_amount = checked ? plan.amount : null
}

// A new option for the pricing page. The owner fills in the wording, link and price.
export function newPlan(now = Date.now()) {
  return {id: `custom-${now.toString(36)}`, name: '', kicker: '', amount: 0, period: '4 weeks', points: [], button: 'Choose this option', group: 'pass',
    featured: false, hidden: false, booking_url: '', product_id: '', momence_confirmed_amount: null}
}

export function movePlan(plans, index, step) {
  const target = index + step
  if (index < 1 || target < 1 || target >= plans.length) return false
  const [plan] = plans.splice(index, 1)
  plans.splice(target, 0, plan)
  return true
}

export function removePlan(plans, index) {
  if (prices.CORE.includes(plans[index]?.id)) return false
  plans.splice(index, 1)
  return true
}

// Fill product numbers from the links, then check the whole list with the
// same rules as the server and the website build. Nothing changes on failure.
export function preparePrices(data) {
  const copy = structuredClone(data)
  for (const plan of copy.plans) {
    if (typeof plan.booking_url === 'string') plan.booking_url = plan.booking_url.trim()
    plan.product_id = checkout.productId(plan.booking_url) || ''
    if (Array.isArray(plan.points)) plan.points = plan.points.map((point) => String(point).trim()).filter(Boolean)
    // A blank class count means no per-class price: store nothing.
    for (const key of ['classes', 'unlimited_weeks']) if (plan[key] === null || plan[key] === '' || plan[key] === undefined) delete plan[key]
  }
  const error = prices.validate(copy)
  if (error) throw Error(error)
  copy.plans.forEach((plan, index) => {
    for (const key of ['classes', 'unlimited_weeks']) if (!(key in plan)) delete data.plans[index][key]
    Object.assign(data.plans[index], plan)
  })
}
