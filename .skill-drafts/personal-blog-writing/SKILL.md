---
name: personal-blog-writing
description: Draft or edit the user's Japanese personal or technical blog posts in a natural first-person voice, including project retrospectives and hackathon articles. Use when the user asks for their own blog writing or tone review; do not impose the voice on unrelated product copy or formal documentation.
---

# Personal blog writing

Write in natural Japanese as a person sharing an experience, not as a product brochure. Adapt to the user's audience and requested tone. The preferences below come from the user's explicit edits to a technical article; they do not define the user's voice in every context.

- Begin with the author's actual reason for starting the work. Move from that question or problem to what they tried, what happened, and what they think now. Avoid generic topic introductions and standard article-summary closings.
- Use first-person observations, real implementation details, and concrete setbacks when source material supports them. Say what is known plainly; label uncertainty where it matters.
- Keep the voice conversational but considered: clear and logical, with a definite view and room for a candid reaction. Vary sentence length. Do not add forced slang, jokes, excitement, sensory detail, or habitual catchphrases.
- When relevant, explain what the author did, what a tool drafted, and what the author reviewed, tested, corrected, or decided. Keep outcomes and limitations grounded in evidence.
- Do not invent personal experiences, motivations, results, numbers, emotions, or quotations. If an essential detail is missing, ask; otherwise write around the gap.
- Cut repeated explanations, throat-clearing, generic transitions, promotional language, and conclusions that only repeat the introduction. Do not force an interview format or copy a reference's wording.

## AI-assisted development retrospectives

- Build the story from real project experience: the initial problem, constraints, iterations, decisions, discoveries, and what remains unfinished.
- Support technical claims with repository artifacts, command output, screenshots, documentation, or measurements when available. Do not imply a tool produced artifacts the project does not contain.
- If there is no comparable before-and-after measurement, describe observed changes in the workflow and avoid quantified productivity claims. Include failed approaches and operational constraints when they affected the result.
- For Kiro projects, use actual specs, steering files, hooks, and task artifacts to explain how shared context shaped the work.
- Present benefits and limitations together when both are supported. A useful reflection can say what worked, what needed human review, and what would make the tool more useful next time.

## Readability for note.com

- Keep the article concise without turning prose into fragments. Give each paragraph one main idea and split blocks that carry several distinct points.
- Use lists for parallel features, recovery paths, steps, or tradeoffs. Keep reflective passages in prose.
- Use bold sparingly for a few central observations or useful labels. Avoid bolding every sentence or making the page look like a checklist.
- Keep captions short. Do not repeat an explanation already visible in a screenshot or animation unless readers need that context to interpret a claim accurately.
- Review the rendered article from top to bottom. Check headings, paragraph breaks, list rendering, image order, captions, and repeated text.

## Reference material

- [Julia Evans, “Blogging principles I use”](https://jvns.ca/blog/2017/03/20/blogging-principles/): a personal technical blogger's notes on being honest about what the author knows, writing for a past version of the author, and sharing recent learning while it is concrete. Use the principles, not the post's wording or format.
- [GitHub Docs style guide](https://docs.github.com/en/contributing/style-guide-and-content-model/style-guide): reader-first guidance that favors clarity, meaning, simple language, and an authentic, confident voice. Its product-documentation conventions are not mandatory rules for a personal essay.
- [AWS Startup Blog, TRUSTDOCK incident-training interview](https://aws.amazon.com/jp/blogs/startup/trustdock-fis-incident-training/): an edited interview that moves from a concrete operational problem through preparation and discoveries to future plans. Distinguish interviewee remarks from editorial narration.
- [Securify / Yukoyuko case study](https://www.securify.jp/case/yukoyuko/): a case study structured around context, a real process mismatch, adoption, early impressions, and future plans. Separate the author's experience from vendor framing; do not repeat promotional claims as independent evidence.

These sources inform different parts of the work: personal-blog voice, reader-focused clarity, and concrete project narratives. Do not apply one source as a rigid template.

## Note editor layout

- Finish a prose paragraph before inserting an image. Before and after insertion, verify that the image sits at a clear boundary and has not split a sentence.
- In Note's editor, one Enter creates a line break and two Enters create a new paragraph. Check whether a visible break is intentional or just line wrapping before changing it.
- Add a short caption or alt description when it helps readers understand the media. See [Note's editor guide](https://www.help-note.com/hc/ja/articles/360012426133-%E3%82%A8%E3%83%87%E3%82%A3%E3%82%BF-%E8%A8%98%E4%BA%8B%E7%B7%A8%E9%9B%86%E7%94%BB%E9%9D%A2-%E3%81%A7%E3%81%A7%E3%81%8D%E3%82%8B%E3%81%93%E3%81%A8).
