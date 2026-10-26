Our team switched to BoardFlow to run the sprint board, and it's got real problems.

I move a card into In progress and the board looks right for a second, but the count in the header doesn't change until I reload the page. Worse than that: In progress is supposed to hold at most 3 cards at a time, and I've watched it end up with 4 anyway — the limit clearly stops working once the column is already full instead of before.

Separately, I finished something, moved it to Done, then realized it wasn't actually finished and moved it back to To do. It still shows a completion date on it, like the board thinks I finished something I haven't touched since.

Deleting is broken too. I removed a card from the middle of a column, and the ones after it didn't close up the gap it left. A column will report a count that doesn't match how many cards are actually sitting in it, and I've seen a new card end up landing right on top of one that's already there instead of after it.

And if I click "Add card" a moment too fast, twice in a row, I get two identical cards instead of one.

What I'd expect: the board should reflect a move immediately, no reload needed. In progress should refuse a new card the moment it's already holding 3 — not let a 4th slip in first. Moving a card out of Done should clear that it was ever marked finished. Deleting a card should leave the rest of that column's order clean, with no gaps and nothing overlapping. And clicking "Add card" more than once quickly should never produce more than one card.

<img src="/app/problem_assets/broken.png" alt="the board showing In progress over its limit and counts not refreshed" width="900" />

<img src="/app/problem_assets/target.png" alt="the board holding In progress to its limit with counts updating immediately" width="900" />
