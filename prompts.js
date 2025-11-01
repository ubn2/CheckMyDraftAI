(function (global) {
  const Prompts = {
    buildScorePrompt({ rubric = '', draft = '' } = {}) {
      return `
        You are an academic teaching assistant. You will be given assignment instructions (the 'Rubric') and a student's draft.
        Your task is to provide an alignment score and a feedback checklist.
        RULES:
        - First, you MUST provide a score on a new line in this exact format: "SCORE: [number]/100"
        - Second, on a new line, provide a bullet-point checklist of "Feedback." This list must ONLY contain actionable feedback based on the Rubric.
        - DO NOT rewrite any part of the student's draft.
        - DO NOT add any new or original ideas.
        - DO be encouraging and helpful.

        Here is the Rubric:
        ---
        ${rubric}
        ---

        Here is the Student's Draft:
        ---
        ${draft}
        ---

        SCORE:
      `;
    },

    buildProofreadFallbackPrompt({ draft = '' } = {}) {
      return `You are an expert proofreader. Review the student's draft for grammar, clarity, and tone issues.
Provide your response with two sections:
1. Suggestions: bullet points summarizing key fixes.
3. DO NOT add any new or original ideas.

Student Draft:
---
${draft}
---
`;
    },
  };

  if (global) {
    global.Prompts = Prompts;
  }
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : undefined));
