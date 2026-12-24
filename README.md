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
npm test         # 39 tests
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
| Dish search | `src/engine/search.js` | No. Vectors are a fallback in `api/ask.js` |
| Recipe library | `src/engine/library.js` | No |
| Ask | `api/ask.js` | Vectors only when alias search recognises nothing; a model may write the reply |
| Make my own | `src/engine/make.js` | No. Fixed cooking rules, then the same food-rule check |
| YouTube search | `api/youtube.js` | No |
| Reply check | `src/engine/guard.js` | No. Rejects links, numbers and ingredients that are not in the records |

## The recipes

Ask searches 1,133 vegetarian dishes:

- **63 catalog dishes**, each with a YouTube video whose link was checked. The weekly plan and swaps use these, plus recipes you make yourself.
- **1,070 library dishes** in `src/engine/library.js`, written in our own words from home-cooking methods (poriyal, khichdi, thepla and so on), each with a hand-picked list of ingredients. They have no checked video and **have not been kitchen-tested**. The app says so on each one.

## What has been tested, and what has not

`npm run eval` checks search on 60 questions across all 1,133 dishes. The score is precision@5: how many of the first five dishes fit the question.

| Precision@5 | 40 questions, first run | 20 new questions, after fixing the bugs the first run found |
|---|---|---|
| Dish-name words only | 40.5% | 16% |
| Alias search (names, ingredients in three languages, region, dish type) | 72% | 75% |
| Vector search (all-MiniLM-L6-v2) | 63.5% | 43% |

- On the 20 new questions, every question got at least one right dish, and 85% of the dishes shown fitted. Later tuning took that to 90%, but that number is no longer from unseen questions.
- The 40 questions were committed before the library was written. Rules for a right answer were drafted with AI help and need a second person to check them.
- The earlier test on the 63 dishes alone is in `docs/eval-results.json`.
- The OpenAI path and YouTube search have only been tested with stand-ins, never with live keys. With an OpenAI key, each fresh server start embeds the whole catalog, which costs about a third of a US cent.
- Nutrition is estimated. Jain rules differ between families. Weight loss portions have not been reviewed by a dietitian. This is not an allergy or medical tool.

Videos belong to their creators, who are not connected with HustleBite.
