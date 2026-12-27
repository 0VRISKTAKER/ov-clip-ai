# What award judges reward, and what the winners share

Read on 27 December 2026.

## How films are picked

- **There is no Oscar scoresheet.** Members vote. Best Picture uses a preferential count; most other winners are the film with the most votes. ([98th Academy Awards rules](https://oscars.org/sites/oscars/files/2025-04/98th_aa_complete_rules.pdf))
- **A short is 40 minutes or less.** Same rules.
- **AI tools "neither help nor harm"** a film's chances, but voters take into account "the degree to which a human was at the heart of the creative authorship". Same rules, 98th awards. Check the current year's before entering anything.
- **Festival programmers put originality first**, and warn about films on familiar subjects handled in a familiar way. ([Sundance programmers](https://www.sundance.org/blogs/pep-talks-and-advice-for-makers-of-short-films-from-our-sundance-programmers/))
- **Script readers** grade premise, plot, character and dialogue separately, then say Pass, Consider or Recommend. ([Final Draft on coverage](https://www.finaldraft.com/blog/what-is-screenplay-coverage))

## Three winners of Best Live Action Short

| Film | What comes out | What it does to the beginning |
|---|---|---|
| [An Irish Goodbye](https://en.wikipedia.org/wiki/An_Irish_Goodbye) | Their mother never left a list of wishes. One brother made it up | The errands were his way of keeping his brother there |
| [I'm Not a Robot](https://en.wikipedia.org/wiki/I%27m_Not_a_Robot_(film)) | She is one | The silly web test was right |
| [The Neighbors' Window](https://en.wikipedia.org/wiki/The_Neighbors%27_Window) | The young couple had been watching them too, for comfort | The envy ran both ways |

**The shape they share, in our reading:** somebody has kept something back, and when it comes out, the beginning means something else. Three films are a pattern worth using, not proof of a rule.

A look at 25 Best Original Screenplay winners (1986 to 2010) found that most were funny, even the dark ones, that they entertained before they were deep, and that the lead was often the opposite of the image they project. ([Scriptshadow, 2011](https://scriptshadow.net/what-i-learned-from-the-last-25-best-original-screenplay-winners/). One writer's opinion.)

## What we built from it

- Writers decide the secret, and the odd detail that proves it, before writing a line.
- Critics answer fifteen yes-or-no questions, with proof from the script. The same questions are shown to the writers.
- The answers fill in a reader's grid and give a verdict: Pass, Consider or Recommend.

We borrow the shape, never the stories. Our critics are software using these ideas. They aren't real critics, and their verdict isn't a prediction of awards.

## Whole films, not only shorts

The owner's aim: a full movie's story, told either in parts or condensed into three to five minutes.

- *Parasite* turns on a reveal around its midpoint, which works because we already know the people and what they want. ([Final Draft](https://www.finaldraft.com/blog/five-takeaways-from-parasite))
- Series made for phones run hook, escalation, reveal, cliffhanger in each part ([Kapwing](https://www.kapwing.com/resources/how-to-create-a-high-quality-micro-drama/)) and cut on the question, not the answer ([Filmustage](https://filmustage.com/blog/how-to-write-a-vertical-drama-script/)).
- At the 2026 Oscars, *One Battle After Another* won Best Picture and *Sinners* won Best Original Screenplay ([PBS](https://www.pbs.org/newshour/arts/heres-a-full-list-of-2026-academy-awards-winners)). We found no reliable account of why members voted as they did, so we claim none.

`server/src/story/movie.ts` plans a film as eight parts with fixed jobs. That layout is our own.
