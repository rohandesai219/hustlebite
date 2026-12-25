# HustleBite

**Live app:** https://hustlebite.vercel.app

Turn what's in your kitchen into a week of vegetarian meals, then send your cook the exact quantities on WhatsApp, in English or Hindi.

<p><img src="docs/screens/home.png" width="200" alt="Kitchen list and follow-up question"> <img src="docs/screens/suggestions.png" width="200" alt="Suggested dishes"> <img src="docs/screens/week.png" width="200" alt="One day of the week plan"> <img src="docs/screens/goal.png" width="200" alt="Daily calories and timeline"> <img src="docs/screens/shopping.png" width="200" alt="Shopping dates"></p>

1. Tap the bowls for what's in your kitchen, or type it.
2. See dishes you can make right now, and narrow them by meal or type (sabzi, roti, chilla, dal). Main ingredients must be ticked; basics such as oil, ginger and spices are assumed.
3. Add a dish with one tap on a small week, or let the app plan every meal.
4. Open a day and send it to your cook, in English or Hindi.
5. Keep shopping lists by date range, with groceries from your plan plus anything you type in.

**My goal** works out BMR, maintenance calories, a gradual daily target, protein, carbs and fat, a realistic date and a full day of food with portions. The maths is in `src/engine/body.js`:

- Resting energy uses Mifflin-St Jeor. Weight ranges use the Indian consensus BMI (healthy up to 22.9).
- Loss is 10% or 20% below maintenance, never more than 500 kcal, and never below 1,200 kcal (women) or 1,500 kcal (men). There is no faster choice.
- Needs are worked out again as weight changes, so dates are later than the simple 7,700 kcal a kilo sum.
- Under 18, pregnancy, breastfeeding, the listed conditions and a past eating disorder get no numbers. Targets below a BMI of 18.5 are refused.
- Details stay in the browser. It is an estimate, not medical advice.

Before you tick anything, Cook shows tested ideas for the next meal, new each day. Every recipe also lists similar dishes. Pictures are drawn from each recipe's ingredients; they are not photos.

Three tabs hold the one journey: kitchen, week, message. Search, saved dishes, Make my own and My goal sit under More.

**AI use.** The journey makes no AI or server call. Search answers from word matching on the phone, and asks the server (and OpenAI, if a key is set) only when it recognises nothing in the question. If that fails, the app still works.

**Timing.** The app times each plan from the first tap on food to opening the message, on the phone only, and offers to share it with feedback on WhatsApp.

There are no food-rule settings. In Ask, say "Jain" or "without garlic" to leave things out.

Also in the app: a weight loss goal with a calorie floor, **Make my own** (a recipe from your ingredients and cooking method, from fixed rules), YouTube search for any channel, and favourites.

## Run it

```bash
npm install
npm run dev      # the app; Ask answers from alias search
npm test         # 63 tests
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
| Ingredient and time checks | `src/engine/rules.js` | No |
| Follow-up question and suggestions | `src/engine/suggest.js` | No |
| Shopping lists by date | `src/engine/lists.js` | No |
| Week plan and shopping | `src/engine/planner.js` | No |
| Cook message | `src/engine/message.js` | No |
| Dish search | `src/engine/search.js` | No. Vectors are a fallback in `api/ask.js` |
| Recipe library | `src/engine/library.js` | No |
| Ask | `api/ask.js` | Vectors only when alias search recognises nothing; a model may write the reply |
| Make my own | `src/engine/make.js` | No. Fixed cooking rules, then the same ingredient check |
| YouTube search | `api/youtube.js` | No |
| Reply check | `src/engine/guard.js` | No. Rejects links, numbers and ingredients that are not in the records |

## The recipes

Ask searches 1,257 vegetarian dishes:

- **63 catalog dishes**, each with a YouTube video whose link was checked. The weekly plan and swaps use these, plus recipes you make yourself.
- **1,194 library dishes** in `src/engine/library.js`, written in our own words from home-cooking methods (poriyal, khichdi, thepla and so on), each with a hand-picked list of ingredients. They have no checked video and **have not been kitchen-tested**. The app says so on each one.

## What has been tested, and what has not

`npm run eval` checks search on 60 questions across all 1,257 dishes. The score is precision@5: how many of the first five dishes fit the question.

| Precision@5 | 40 questions, first run | 20 new questions, after fixing the bugs the first run found |
|---|---|---|
| Dish-name words only | 40.5% | 16% |
| Alias search (names, ingredients in three languages, region, dish type) | 72% | 75% |
| Vector search (all-MiniLM-L6-v2) | 63.5% | 43% |

- On the 20 new questions, every question got at least one right dish, and 85% of the dishes shown fitted. Later tuning took that to 90%, but that number is no longer from unseen questions.
- After adding 124 one-ingredient dishes (1,257 in all), alias search scores 84% on the first 40 and 78% on the 20. Vector search scores 67.5% and 48%.
- The 40 questions were committed before the library was written. Rules for a right answer were drafted with AI help and need a second person to check them.
- The earlier test on the 63 dishes alone is in `docs/eval-results.json`.
- The OpenAI path and YouTube search have only been tested with stand-ins, never with live keys. With an OpenAI key, each fresh server start embeds the whole catalog, which costs about a third of a US cent.
- Nutrition is estimated. Jain rules differ between families. Weight loss portions have not been reviewed by a dietitian. This is not an allergy or medical tool.

Videos belong to their creators, who are not connected with HustleBite.
