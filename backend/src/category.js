/** Fixed list of decisions every project request should settle. Array order = question priority order. */
export const CATEGORIES = Object.freeze([
  {
    id: "deliverable",
    label: "Deliverable",
    question: "What exactly should be delivered?",
    priority: "High",
    ordinal: 0,
  },
  {
    id: "pages",
    label: "Pages / screens",
    question: "How many pages or screens are needed, and which ones?",
    priority: "High",
    ordinal: 1,
  },
  {
    id: "features",
    label: "Features",
    question: "What must it do? Please list the must-have features.",
    priority: "High",
    ordinal: 2,
  },
  {
    id: "deadline",
    label: "Deadline",
    question: "By what date should it be delivered?",
    priority: "High",
    ordinal: 3,
  },
  {
    id: "done",
    label: "Definition of done",
    question: "How will we both agree the work is finished?",
    priority: "High",
    ordinal: 4,
  },
  {
    id: "content",
    label: "Content",
    question: "Who will provide the text, images and other content, and by when?",
    priority: "Medium",
    ordinal: 5,
  },
  {
    id: "responsibilities",
    label: "Responsibilities",
    question: "Who is responsible for what (feedback, approvals, hosting, accounts)?",
    priority: "Medium",
    ordinal: 6,
  },
  {
    id: "budget",
    label: "Budget",
    question: "What is the budget for this work?",
    priority: "Medium",
    ordinal: 7,
  },
  {
    id: "design",
    label: "Design / style",
    question: "Can you share example sites or styles you like?",
    priority: "Low",
    ordinal: 8,
  },
]);

export const Category = Object.fromEntries(
  CATEGORIES.map((c) => [c.id.toUpperCase(), c])
);

const BY_ID = new Map(CATEGORIES.map((c) => [c.id.toLowerCase(), c]));

/**
 * Look up a Category by its id (case-insensitive).
 * @param {string} id
 * @returns {typeof CATEGORIES[number] | null}
 */
export function categoryFromId(id) {
  if (typeof id !== "string") return null;
  return BY_ID.get(id.toLowerCase()) ?? null;
}
