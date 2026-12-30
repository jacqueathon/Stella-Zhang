# More varied networking questions

- Contributor: Jordan Cheng
- Task branch: `jordan/varied-questions`, based on `origin/main` at `2428364`
- Checkpoint: Jordan Version 32 - Stop questions from making claims about the student

## Why

On 29 December 2026 the daily run with Qwen 4 passed 30 of 32 drafts, but 15 of the 32 questions asked about an "obstacle" and 10 used "matters most". The writing instruction itself contained that wording and Qwen 4 copied it.

## Changes

- Each draft is told to ask one of six kinds of question: a choice, beginners' mistakes, a first step, a real example, signs that it works, or when it is not enough. The kind changes by event, day and retry.
- A question or follow-up that uses the stock wording is rejected and rewritten.
- Career fair drafts ask one thing instead of two, and avoid "require" and "typically", which caused both withheld drafts. The follow-up no longer says "the careers industry".
- A question that says anything about the student, or guesses the listener's job, is rejected and rewritten.
- Follow-ups use three simpler kinds that also suit a list or a type of session.
- The writer is told to avoid seven words that kept failing the topic rule, such as "priorities" and "knowledge".
- The practice report adds a VARIETY line that counts repeated wording.

The checker's decisions are unchanged. Only the text of one rewrite hint differs.

## Remaining

- Version 32 has not been run with a real model. Repeat the practice run and read the drafts before merging.
- Results after this change use a new prompt version, so they appear separately from earlier runs.

## Practice run of Version 31, 29 December 2026

`qwen4-abliterated:q4` wrote and `qwen2.5:14b` checked. 14 of 16 accepted, against 16 on 28 December. "Obstacle" and "matters most to" fell from 5 of 16 questions each to none. The checker accepted one question with an invented claim ("I'm doing competitor comparisons for my own marketing") and one that guessed the listener's job ("In your marketing work"). Version 32 refuses both. This also shows the checker can miss claims about the student inside the question, so human review stays essential.
