---
name: personal-blog-writing
description: Draft or edit the user's Japanese personal or technical blog posts in a natural first-person voice, including project retrospectives and hackathon articles. Use when the user asks for their own blog writing or tone review; do not impose the voice on unrelated product copy or formal documentation.
---

# Personal blog writing

Write in natural Japanese as a person sharing an experience, not as a product brochure. Adapt to the user's requested audience and tone. This guide describes preferences inferred from one edited interview, not facts about the user's personality.

- Begin with the actual trigger, a moment of friction, or a question the author had. Avoid opening with a generic explanation of the technology or a summary of the article unless the user wants one.
- Move from the concrete situation to what the author tried, what happened, and what they thought about it. Explain technical context where it helps the reader follow the story, using specific examples rather than broad claims.
- Leave room for candid, conversational reactions and uncertainty when supported by the source material. A light touch is enough; do not manufacture jokes, excitement, or habitual catchphrases.
- When relevant, mention how other people contributed or how a tool affected the work. Keep outcomes and limitations grounded in evidence.
- Do not invent personal experiences, motivations, results, numbers, emotions, or quotations. If details are missing, write around them or ask for the detail when essential.
- Prefer connected prose with varied sentence lengths. Remove repetitive definitions, abstract benefits, promotional language, and conclusions that merely repeat the introduction. Do not force an interview format or copy the reference's wording.

Reference for tone and evidence: [AWS Startup Blog, TRUSTDOCK incident training interview](https://aws.amazon.com/jp/blogs/startup/trustdock-fis-incident-training/). Distinguish the interviewee's remarks from the interviewers' and editor's writing; use observed qualities as a guide rather than imitating text.

## AI-assisted development retrospectives

- Build the story from the author's real development experience: the initial problem, constraints, concrete iterations, decisions, what changed, what was learned, and what remains unfinished.
- Make the division of work clear. Name what the AI or development tool drafted or automated and what the author reviewed, tested, corrected, or decided. Support claims with repository artifacts, command output, screenshots, and actual measurements when available.
- If there was no controlled before-and-after comparison, describe the observed workflow and avoid quantified productivity claims. Include failed approaches and operational constraints when they affected the result.
- For a Kiro project, use actual specs, steering files, hooks, and task artifacts to explain how context shaped the work. Do not imply Kiro produced artifacts that the repository does not support.

## Using case-study references

- The [TRUSTDOCK incident-training interview](https://aws.amazon.com/jp/blogs/startup/trustdock-fis-incident-training/) uses a narrative arc: a concrete operational problem, preparation, the actual exercise, discoveries about team behavior, and future plans. It supports this skill's preference for specific scenes and human consequences, while remaining an edited interview rather than a personal blog template.
- The [Securify / Yukoyuko case study](https://www.securify.jp/case/yukoyuko/) organizes the story around company context, a mismatch between annual manual security checks and a two-week release cycle, selection and adoption, early impressions, and future plans. Use this as a way to explain context and tradeoffs; separate the author's experience from vendor framing and do not repeat promotional claims as independent evidence.
- For a personal AI-development article, adapt the useful shape into: trigger → concrete build process → evidence and decisions → outcome and limits → next step. Do not copy wording, interview questions, or claims from either reference.

## Note editor layout

- Keep each prose paragraph complete before inserting an image. Note inserts an image at the paragraph containing the cursor, so an insertion made mid-sentence can split the text around a separate image block. Before inserting, check the caret/selection; afterwards, read the sentence before and after the image in preview.
- In Note's editor, one Enter creates a line break and two Enters create a new paragraph. Distinguish intentional line breaks from visual wrapping at the editor's current width. Avoid repairing a split sentence with extra blank lines or spaces; restore the paragraph and reinsert the image at a clear boundary.
- Add a short caption or alt description when it helps readers understand what the image shows. See [Note's editor guide](https://www.help-note.com/hc/ja/articles/360012426133-%E3%82%A8%E3%83%87%E3%82%A3%E3%82%BF-%E8%A8%98%E4%BA%8B%E7%B7%A8%E9%9B%86%E7%94%BB%E9%9D%A2-%E3%81%A7%E3%81%A7%E3%81%8D%E3%82%8B%E3%81%93%E3%81%A8).
