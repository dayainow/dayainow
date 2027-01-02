<div align="center">

<img width="84" alt="" src="assets/brand/mascot-happy.svg">

# Capsule Chess

**Five ranks. Five files. Can you checkmate the Red king in seven moves?**

[**Play your first match →**](https://dayainow.github.io/dayainow/campaign/1?firstBattle=1&lang=en)　·　[Mate in one](https://dayainow.github.io/dayainow/practice/1?lang=en)　·　[Learn the moves](https://dayainow.github.io/dayainow/learn/king?lang=en)　·　[한국어](README.ko.md)

</div>

<p align="center">
  <a href="https://dayainow.github.io/dayainow/?lang=en"><img width="29%" src="assets/store/screenshots/en/07-opening.png" alt="Meet the Blue team"></a>
  <a href="https://dayainow.github.io/dayainow/campaign/1?firstBattle=1&amp;lang=en"><img width="29%" src="assets/store/screenshots/en/02-battle.png" alt="A five-by-five battle"></a>
  <a href="https://dayainow.github.io/dayainow/daily?lang=en"><img width="29%" src="assets/store/screenshots/en/04-daily.png" alt="The daily puzzle"></a>
</p>

## Win your first three stars

[Start on the board](https://dayainow.github.io/dayainow/campaign/1?firstBattle=1&lang=en) as Blue against Sleepy Red. No account or install needed.

1. Tap the **glowing blue pawn** in the middle file. Tap the dot one square ahead to move it.
2. After Red replies, look for a way to bring your queen or bishop into play. Get a pawn to the far edge and it evolves into a queen.
3. Trap the Red king in check. Win the first stage in **seven moves or fewer** without hints or undo to earn all three stars.

Have a minute? [Solve today’s puzzle](https://dayainow.github.io/dayainow/daily?lang=en). New to chess? [Move the king](https://dayainow.github.io/dayainow/learn/king?lang=en) one square at a time to collect three stars.

## Same board, three opponents

In your first match, tap **Attack** beside Sleepy Red, then **Trap → After**. One opponent checks your king with a rook. Another forks your rook and bishop with a knight. Explore the sample position without changing your match.

The [rules engine](src/engine/chessEngine.ts) generates legal moves. The [AI](src/engine/chessAI.ts) scores them. In league play, [rival styles](src/engine/rivalStyle.ts) break ties between top moves. See the [4,000 simulated games](DEVELOPMENT.ko.md#상대의-수를-읽는-법) behind the balance check.

## What you can play

[Open your first capsule](https://dayainow.github.io/dayainow/?lang=en) to explore **5 league stages**, **10 Dojo puzzles** and a daily challenge. Progress stays in this browser. Language links apply to this visit and leave saved preferences intact.

The full game has 20 stages and 120 Dojo puzzles. Mobile store release is pending. [Support and privacy](https://dayainow.github.io/dayainow/site/)

## Run locally

Use Git, Node.js 22.22+ and npm. This sparse checkout fetches the game from a repository with several projects.

```sh
git clone --depth 1 --filter=blob:none --sparse https://github.com/dayainow/dayainow.git
cd dayainow
git sparse-checkout set capsule-chess
cd capsule-chess
npm ci
npm run web
```

Open the web URL printed by Expo if the browser doesn't open automatically. Tap the capsule and choose **Start first battle**. Stop with `Ctrl+C`. Next time, run `npm run web` from the game folder.

**Checks** · Run `npm test -- --runInBand` and `npx tsc --noEmit` from the same folder.

[Puzzle solver](src/engine/mateSolver.ts) · [First-move guide](src/game/guide.ts) · [Web deployment](../.github/workflows/capsule-chess-pages.yml) · [Development notes (KR)](DEVELOPMENT.ko.md)

---

[English](https://dayainow.github.io/dayainow/?lang=en) · [한국어](https://dayainow.github.io/dayainow/?lang=ko) · [日本語](https://dayainow.github.io/dayainow/?lang=ja) · [Español](https://dayainow.github.io/dayainow/?lang=es) · [Português](https://dayainow.github.io/dayainow/?lang=pt) · [Deutsch](https://dayainow.github.io/dayainow/?lang=de) · [Français](https://dayainow.github.io/dayainow/?lang=fr)
