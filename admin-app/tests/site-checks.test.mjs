import test from 'node:test'
import assert from 'node:assert/strict'
import {judgeDeploy,judgeCertificate,judgeDomain,judgeMail,judgeCheckout,hasRetreatForm,formActionProblem} from '../lib/site-checks.mjs'

const now = Date.parse('2026-12-09T12:00:00Z')
const commit = (message, minutesAgo) => ({commit: {message, committer: {date: new Date(now - minutesAgo * 60000).toISOString()}}})

test('a published change that never reached the website is flagged after a grace period', () => {
  assert.equal(judgeDeploy({commit: null}, null, now).status, 'warn')
  assert.equal(judgeDeploy({commit: 'a'.repeat(40)}, {status: 'identical', commits: []}, now).status, 'pass')
  assert.equal(judgeDeploy({commit: 'a'.repeat(40)}, {status: 'ahead', commits: [commit('Update prices', 5)]}, now).status, 'pass')
  const stuck = judgeDeploy({commit: 'a'.repeat(40)}, {status: 'ahead', commits: [commit('Update prices', 45)]}, now)
  assert.equal(stuck.status, 'fail')
  assert.match(stuck.detail, /45 minutes.*Update prices/)
  assert.equal(judgeDeploy({commit: 'a'.repeat(40)}, {status: 'ahead', commits: [commit('Upload photo [skip netlify]', 90)]}, now).status, 'pass')
})

test('certificate and domain expiry warn early and fail late', () => {
  assert.equal(judgeCertificate('Feb 25 15:23:48 2027 GMT', now).status, 'pass')
  assert.equal(judgeCertificate(new Date(now + 15 * 86400000).toUTCString(), now).status, 'warn')
  assert.equal(judgeCertificate(new Date(now + 3 * 86400000).toUTCString(), now).status, 'fail')
  assert.equal(judgeCertificate(undefined, now).status, 'warn')
  const rdap = (date) => ({events: [{eventAction: 'registration', eventDate: '2019-07-09T09:04:22Z'}, {eventAction: 'expiration', eventDate: date}]})
  assert.equal(judgeDomain(rdap('2027-07-09T09:04:22Z'), now).status, 'pass')
  assert.equal(judgeDomain(rdap('2027-01-09T09:04:22Z'), now).status, 'warn')
  assert.equal(judgeDomain(rdap('2026-12-15T09:04:22Z'), now).status, 'fail')
  assert.equal(judgeDomain(null, now).status, 'warn')
})

test('email records: Google mail, a single SPF that includes Google, and DMARC', () => {
  const mx = ['aspmx.l.google.com.', 'alt1.aspmx.l.google.com.']
  const good = judgeMail({mx, txt: ['v=spf1 include:_spf.google.com ~all'], dmarc: ['v=DMARC1; p=none;']})
  assert.deepEqual(good.map((row) => row.status), ['pass', 'pass', 'pass'])
  const twoSpf = judgeMail({mx, txt: ['v=spf1 a mx include:_spf.mlsend.com ?all', 'v=spf1 include:eu-sender.zohoinvoice.com'], dmarc: []})
  assert.equal(twoSpf[1].status, 'warn')
  assert.match(twoSpf[1].detail, /2 SPF records/)
  assert.equal(twoSpf[2].status, 'warn')
  assert.equal(judgeMail({mx: [], txt: [], dmarc: []})[0].status, 'fail')
})

test('checkout links: missing products and price disagreements are caught', () => {
  const plan = {id: 'unlimited', name: 'Unlimited V Flow', product_id: '973006', amount: 72, booking_url: 'https://momence.com/m/973006'}
  const page = 'https://momence.com/Vanessa-Flow-Yoga/membership/UNLIMITED-V-Flow%3A-%C2%A372-(around-%C2%A39%2Fclass)/973006'
  assert.equal(judgeCheckout(plan, page).status, 'pass')
  assert.equal(judgeCheckout({...plan, amount: 75}, page).status, 'warn')
  assert.equal(judgeCheckout(plan, 'https://momence.com/m/973006').status, 'fail')
  assert.equal(judgeCheckout({...plan, hidden: true}, 'https://momence.com/m/973006').status, 'warn')
  assert.equal(judgeCheckout({...plan, product_id: ''}, '').status, 'fail')
})

test('the retreat Save my spot form is recognised only when Netlify can register it', () => {
  assert.ok(hasRetreatForm(`<form class="rt" name="retreat-enquiry" method="POST"><input type="hidden" name="form-name" value="retreat-enquiry">`))
  assert.ok(hasRetreatForm(`<form action='/x' name='retreat-enquiry'><input name='form-name' type='hidden' value='retreat-enquiry'>`))
  assert.equal(hasRetreatForm('<form name="contact"><input type="hidden" name="form-name" value="contact">'), false)
})

test('a retreat form must name its thank-you page as an .html file', () => {
  assert.equal(formActionProblem('/retreat-preview/siesta-soul-retreat-thank-you.html'), '')
  assert.equal(formActionProblem('/retreat-preview/siesta-soul-retreat-thank-you.html?f=retreat-enquiry'), '')
  assert.match(formActionProblem('/retreat-preview/siesta-soul-retreat-thank-you'), /plain page/)
  assert.match(formActionProblem(''), /no thank-you/)
})
