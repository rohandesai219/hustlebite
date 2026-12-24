# HustleBite

**Live app:** https://hustlebite.vercel.app

Plan a week of vegetarian meals that follow your home's food rules, then send your cook the exact quantities on WhatsApp, in English or Hindi.

<p><img src="docs/screens/week.png" width="200" alt="Week plan"> <img src="docs/screens/swap.png" width="200" alt="Swap choices based on the kitchen list"> <img src="docs/screens/send.png" width="200" alt="Hindi message for the cook"> <img src="docs/screens/make.png" width="200" alt="Make my own recipe"> <img src="docs/screens/ask1.png" width="200" alt="Ask HustleBite"></p>

Pick what's in your kitchen on Home. The plan uses those ingredients first, and Swap lists every dish that fits, showing what it uses and what else it needs.

Also in the app: a weight loss goal with a calorie floor, **Make my own** (a recipe from your ingredients and cooking method, from fixed rules), YouTube search for any channel, and favourites.

## Run it

```bash
npm install
npm run dev      # the app; Ask answers from alias search
npm test         # 31 tests
npm run audit:catalog
```

Needs Node 22.13 or later. To run the serverless function locally as well, use `npx vercel dev`.

## Deploy on Vercel

Import this repository. `vercel.json` already holds the settings. The app works with no environment variables.

To switch on vector search and written replies in Ask, add `OPENAI_API_KEY` in the Vercel project settings. Set a spending cap in your OpenAI account first, because `/api/ask` is public. Its limit of 10 questions a minute per visitor is kept in memory, so it slows abuse but does not stop it.

To switch on YouTube search inside the app, add `YOUTUBE_API_KEY` (YouTube Data API v3). Google limits free searches per day for the whole app. Without the key, the app opens youtube.com and lets you paste a link back.

## How it works

| Part | File | Uses AI? |
|---|---|---|
| Food rules | `src/engine/rules.js` | No. Plan, swap, lock, search, shopping and the message all call it |
| Week plan and shopping | `src/engine/planner.js` | No |
| Cook message | `src/engine/message.js` | No |
| Dish search | `src/engine/search.js` | Alias search first |
| Ask | `api/ask.js` | Vectors only when alias search recognises nothing; a model may write the reply |
| Make my own | `src/engine/make.js` | No. Fixed cooking rules, then the same food-rule check |
| YouTube search | `api/youtube.js` | No |
| Reply check | `src/engine/guard.js` | No. Rejects links, numbers and ingredients that are not in the records |

## What has been tested, and what has not

`npm run eval` compares search methods on 40 labelled questions. Results are in `docs/eval-results.json`.

| Recall@5 | All 40 | Vague questions (14) |
|---|---|---|
| Alias search | 71.3% | 21.4% |
| Vector search (all-MiniLM-L6-v2) | 57.2% | 37.1% |
| Alias first, vectors if nothing is recognised | 74.3% | 30.0% |

- The third row was designed after seeing the first two, on the same questions. It needs a fresh question set.
- The OpenAI path has only been tested with a stand-in, never with a live key.
- YouTube search has only been tested with a stand-in, never with a live key.
- Labels were drafted with AI help and need a second person to check them.
- Nutrition is estimated. Jain rules differ between families. Weight loss portions have not been reviewed by a dietitian, and Make my own recipes have not been kitchen-tested. This is not an allergy or medical tool.

Videos belong to their creators, who are not connected with HustleBite.
