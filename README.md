![Beyond Words: English idioms by meaning, not word for word](docs/images/cover.png)

# Beyond Words

A free web app that teaches Turkish students everyday English expressions by their meaning, and explains the mistake when a sentence is translated word for word.

**Live app:** [beyond-words-tr.web.app](https://beyond-words-tr.web.app)

The app interface is in Turkish, because its users are Turkish students learning English.

This is a school project and the study around it is still running. Please do not enter made-up answers on the live site. To try things out, run the app [on your own computer](#run-it-on-your-computer), where your answers stay in your browser.

## The problem

Many Turkish students read and write English idioms one word at a time. "I'm over the moon" becomes *Ayın üzerindeyim*, "I am standing on top of the moon". It also happens in the other direction: Turkish describes heavy rain as water pouring out of a glass, so a student may write "It is raining like from the glass" instead of "It's raining cats and dogs".

A dictionary gives the meaning, but it does not show the student where the sentence went wrong or why. Beyond Words tries to do both.

## Features

- **Ten short stories, fifty expressions.** The stories follow Mia, who spends a year in İzmir. Students guess each expression from the scene before they see its meaning.
- **Word-for-word against real meaning.** Each expression page first shows the literal translation, then what people actually mean, when to use it and how it compares with Turkish.
- **Seven kinds of exercises:** meaning, fill the gap, listening, does it fit, choose the reply, word order and fix the mistake. Wrong answers come back later in the same session.
- **Sentence writing with feedback.** Students write their own sentence for a given situation, and the checker explains what to change.
- **Spaced review** after 1, 3, 7, 16 and 35 days.
- **Works offline.** It can be installed on a phone like an app, and it keeps working without a connection after the first visit.
- **No student accounts.** Students enter only a code such as `OGR-07`, never a name.
- **Teacher panel** for viewing and exporting records. It needs Firebase, so it is off in the local version.
- **Test and survey screens** used in the school study.

## Screenshots

| Welcome | Story | Meaning |
|:---:|:---:|:---:|
| <img src="docs/images/welcome.png" width="250" alt="Welcome screen asking for a student number"> | <img src="docs/images/story.png" width="250" alt="Story scene where the student guesses what over the moon means"> | <img src="docs/images/meaning.png" width="250" alt="Expression page showing the literal Turkish translation first"> |
| **Exercise** | **Sentence check** | **Units** |
| <img src="docs/images/exercise.png" width="250" alt="Fill the gap exercise with the correct answer selected"> | <img src="docs/images/sentence-check.png" width="250" alt="Sentence check with corrections and explanations in Turkish"> | <img src="docs/images/units.png" width="250" alt="List of story units"> |

## The sentence checker

This is the part of the project I would look at first. It checks a sentence written freely by a student, marks what is wrong and explains why in Turkish. It is made of fixed rules: no AI model, no API key, no server. It runs in the browser, works offline and always gives the same answer to the same sentence.

Here is real output from the app. The situation is a neighbour's dog that barks for hours every night.

| Step | Result |
|---|---|
| **Student writes** | I'm fed up from this dog, it don't stops. |
| **Verdict** | *Neredeyse oldu* (Almost) |
| **Corrected** | I'm fed up **with** this dog, it **doesn't stop**. |
| **from → with** | Marked as a translation from Turkish: Turkish says *-den bıkmak* ("to be fed up **from**"), but English always uses "fed up **with**". |
| **don't → doesn't** | With he, she and it, use "doesn't". |
| **stops → stop** | The verb stays in its base form after "don't". |

The app shows the explanations in Turkish. They are translated here.

A few more real results:

| Sentence | What the checker says |
|---|---|
| I see him once on blue moon. | Almost. "in", not "on", and "a" is missing. |
| It is raining like from the glass. | Almost. Translated word for word from Turkish. English says "It's raining cats and dogs". |
| I'm very happy because I won a prize. | Try again. The meaning is right, now say it with "I'm over the moon". |
| I'm fed up with this dog. | Correct. |

### How it decides

1. **First look.** Is it empty, in Turkish, or a copy of the sample answer?
2. **Find the expression.** Is it complete, missing a word, or using a wrong word? Did the student say the same thing in other words?
3. **Translation from Turkish.** 58 rules catch typical word-for-word patterns.
4. **Fit.** Does the expression sit correctly in the sentence, and does it suit the situation?
5. **Grammar and spelling.** Common mistakes are corrected.

Steps 1 to 4 decide the verdict. A mistake found only in step 5 is shown but does not make the answer wrong, because the app teaches the expression first.

The main principle is to stay silent when unsure. Telling a student that a correct sentence is wrong does more harm than missing a mistake. The tests therefore run the rules over more than a thousand correct sentences to look for false alarms, next to 177 example student sentences with expected results.

### What it cannot do

It does not understand meaning. It accepts "I'm over the moon because my cat is dead", and it says nothing about mistakes that no rule covers.

The code is in [`public/js/check/`](public/js/check). [docs/KONTROL_MOTORU.md](docs/KONTROL_MOTORU.md) (in Turkish) explains how to add rules or reuse the checker in another project.

## Built with

- HTML, CSS and plain JavaScript modules, with no framework and no build step
- Service worker and web app manifest for offline use and installation
- `localStorage` first, with optional sync to Cloud Firestore
- Firebase Hosting, Authentication (teacher only) and Firestore security rules
- The browser's own speech synthesis for listening
- SVG illustrations written in code, so there are no image files to load
- Node's built-in test runner, and Python for checking the content files

## Run it on your computer

You need Python 3, or any other static file server. There is nothing to install or build.

```
python -m http.server 8080 --directory public
```

Open `http://localhost:8080` and enter any code, for example `DEMO-01`.

In this repository `FIREBASE_CONFIG` is `null`, so the app runs in local mode. Firebase is not loaded and all records stay in your browser. The only outside request is for the fonts, which come from Google Fonts.

### Connecting your own Firebase project

1. Create a Firebase project and add a web app to it.
2. Paste its settings into [`public/js/config.js`](public/js/config.js):

   ```js
   export const FIREBASE_CONFIG = {
     apiKey: "...",
     authDomain: "your-project.firebaseapp.com",
     projectId: "your-project",
     storageBucket: "your-project.firebasestorage.app",
     messagingSenderId: "...",
     appId: "..."
   };
   ```

3. In [`firestore.rules`](firestore.rules), replace `ogretmen@example.com` with the teacher's email address.
4. Follow [docs/DEPLOY.md](docs/DEPLOY.md) (in Turkish) for the database, teacher login and publishing.

## Tests

```
npm test
```

```
python -m unittest discover -s tools/tests -t .
```

```
python tools/validate_content.py
```

The first command needs a recent version of Node.js (checked with version 26) and no packages. The second needs Python 3.11 or later. The third checks the lesson files for missing fields, broken patterns and answers that leak into the questions.

The Firestore security rules have their own tests in `tests/rules`. They run in the Firebase emulator and need Java 21 or later:

```
cd tests/rules
npm install
npm test
```

## Folder structure

```
public/            the app itself
  data/            expressions, stories, rules and the sample test
  js/check/        sentence checker
  js/core/         lessons, review schedule, storage, test mode
  js/firebase/     optional sync and teacher panel
  js/ui/           exercises, stories and SVG drawings
tests/             JavaScript tests and Firestore rules tests
tools/             content validator, icon generator and their Python tests
docs/              documents and images
firestore.rules    database security rules
```

## About the study and this repository

Beyond Words was made as a school English project, and it is being used in a study that is not finished. There are no results to share yet.

- `public/data/test.json` is **only a sample**. Its questions were written for this repository. The real test will not be published before the study ends.
- Some research content and scripts are left out for the same reason.
- Most documents in `docs/`, the notes in `tools/` and many code comments are in Turkish. [docs/contracts.md](docs/contracts.md), which describes the data formats, is in English.
