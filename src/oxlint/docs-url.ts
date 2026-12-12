/** Every rule, docs page, and preset points at one URL shape. */
export const REPOSITORY_URL = "https://github.com/felixnorden/effect-conventions";

/** The page that explains one rule, its premise and its exemplar. */
export const docsUrl = (rule: string): string =>
  `${REPOSITORY_URL}/blob/main/docs/rules/${rule}.md`;

/** The guide a reader needs before the first line of Effect code. */
export const guideUrl = (): string => `${REPOSITORY_URL}/blob/main/docs/effect-conventions.md`;
