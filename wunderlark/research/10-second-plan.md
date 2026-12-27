# The second plan

Researched on 27 December 2026. Items under "Being tested" are not claims yet.

## What we got wrong

- We kept rewording instructions to one small writing model. We hadn't compared it with another.
- Our first set of tougher critics failed their own exam: one passed everything, one failed everything. This fits published work. Small open judges pick the better piece of writing 56 to 66% of the time, where a coin gets 50%. ([LitBench](https://arxiv.org/html/2507.00769v1), table A.1)
- We said drawing smaller pictures would save time. Our pictures were already 640 by 368.

## Story writers we looked at

| Model | Licence | Decision |
|---|---|---|
| Qwen3.5 9B | Apache 2.0 | Current writer |
| [Gemma 4 12B](https://huggingface.co/google/gemma-4-12B-it-qat-q4_0-gguf) | Apache 2.0 | Being tested. 7.0 GB |
| [POLARIS-9B](https://github.com/RishanthRajendhran/POLARIS) | Researchers only, on request | Not used. It was trained on copyrighted stories |
| [POLARIS-no-HRI-9B](https://huggingface.co/rishanthrajendhran/POLARIS-no-HRI-9B) | "Other", no terms given | Not used unless its authors state terms that allow it |

POLARIS matters as evidence. Its authors report readers preferring it to the plain 9B model it came from 67.5% of the time, so a small model can write much better than ours does today. ([Paper](https://arxiv.org/html/2606.04095v1))

## Judging

- Comparing a new story with a known good one agreed with people more often than the older method: 0.75 against 0.64, using large paid models. ([Paper](https://arxiv.org/html/2504.15784v1)) We haven't shown that it holds for a small one.
- So software critics can filter out faults. They don't get to declare a story great. The owner reads it before filming.

## Being tested

1. Both writers on the same scene, the same eight-part movie, and the same critics' exam.
2. Where drawing time goes: the decoder, the size of reference pictures, and the number of steps.

## Free graphics cards online

Kaggle and similar services lend graphics cards for a limited number of hours a week. We couldn't read their terms on commercial use, so nothing here depends on them.

## Results so far

**Critics, second exam.** One question at a time, with an example of a yes and a no. The strong script got 10 of 15 and the weak one 7. Right order, but too close to trust, and both came out as "Pass". Two faults seen: a critic looked for the example's slammed door in the script, and the strong script lost points for things it does have. They stay out of the app until they do better.

**First movie plan, Qwen3.5 9B: rejected.** It lost its own story by part three, and took our part names literally ("The floor opens" became a floor).

**First Gemma run: thrown out.** Our size check rejected the file and the 4B model answered in its place, without saying so. `WL_LLM_FILE` now runs exactly the file it's given or stops.

**Gemma 4 12B, run properly.** Both of its plans held one story through all eight parts, and neither plan from the old writer's family did. It takes about eight minutes a plan on four processor cores. It is now the writer to beat. Still weak: the other main character went missing for five parts, and the plan didn't say who did half of what its premise promised. The planner now checks for both.
