# spice-rack-store

**This README was written by Grok after reading the repository files.**

## Project Direction
An online store (Woolong store) for merch/products, using Gooten for print-on-demand fulfillment, Vercel for hosting, with API proxies for products and orders, plus Solana-related tracking.

## Current Progress
- Large index.html frontend.
- API routes: products.js (proxies to Gooten with auth/rate-limit considerations) and orders.js.
- solana-tracker.js and vercel.json for deployment.
- package.json with Upstash Redis for rate limiting.
- Image assets present.

## Next Tasks
- Complete and test the full order flow.
- Secure environment variables and API keys.
- Integrate payments (crypto/fiat).
- Polish UI and product display.
- Deploy to Vercel and verify live store.
- Add more product management or inventory features.
