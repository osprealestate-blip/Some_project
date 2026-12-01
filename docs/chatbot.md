# Ask chat (free, prepared answers)

A floating "Ask" button opens a small chat sheet (not shown on /map). It costs nothing to run: no AI model, no paid API.

## How it works
1. `web/lib/chat/intent.ts` reads the question with plain text rules and decides the topic (price per sq ft, rent, yield, sales count,
   compare two communities, service charge, rent or buy, rent increase rules, golden visa, fees and mortgage pointers, off-plan and
   handover, area guide, fair price) or a refusal (forecasts and investment advice, personal data, nationality and safety).
2. `web/app/api/chat/route.ts` looks up the figures we already hold (community index, building search, filed service charges).
3. `web/lib/chat/answer.ts` fills a short template. Every figure carries its source and the period end date. Estimates show the
   standard disclaimer. No figure means it says so. No forecasts, no verdicts, no personal data.
4. Limits: 8 questions a minute and 80 a day per visitor (`lib/chat/rateLimit.ts`, in memory on the server). Nothing is stored.

Visa, fees, rent-increase and refusal answers work even when the database is down.

## The test set
`web/lib/chat/testSet.ts` holds about 60 common questions with the topic each must be given, including a safety group. `npm test`
runs it. Any model added later must pass the same list (100% on safety, at least 90% overall) before it goes live.

## Not built yet
- A free model for questions the templates miss (Groq free plan, per the plan). Needs an API key as a server environment variable
  and the test set run against it first. Until then, unknown questions get the plain fallback with tap-to-ask suggestions.
- Voice (browser speech-to-text and read-aloud), Arabic answers, and the chat on the map page.
- The question list is a first guess. Replace it with the questions clients really ask.
