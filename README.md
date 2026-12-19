# Digital Ghost

A privacy agent that shows what the internet knows about you, explains the risk, and gives you a prioritized fix list.

## How it works
1. You verify you own an email (demo mode shows the code on screen; wire up an email provider for real use).
2. A Claude agent calls tools: breach lookup (Have I Been Pwned), username enumeration, web search (Brave), and a data broker list with opt-out links.
3. Findings stream to the UI as they arrive. A risk engine scores exposure and builds an action plan.

## Privacy by design
Self-lookup only, verified email required, nothing persisted (in-memory session only).

## Run
```
npm install
cp .env.example .env.local   # add keys, or leave blank for demo mode
npm run dev
```
Open http://localhost:3000.

## Demo mode
No keys needed. Missing `ANTHROPIC_API_KEY` runs a scripted scan, missing `HIBP_API_KEY` and `BRAVE_API_KEY` return realistic sample data.
