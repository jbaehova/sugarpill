import type { TrialDraft } from '../core/types';

/** Small fixture for `?demo`: a made-up company helpdesk assistant vs. a cheap plain model. */
export const demoDraft: TrialDraft = {
  title: 'Demo: Acme helpdesk assistant vs. sugar pill',
  treatment: { label: 'Acme Assist', costPerAnswer: 0.042, medianLatencyMs: 6200, source: 'demo' },
  placebo: { label: 'Plain cheap model', costPerAnswer: 0.0003, medianLatencyMs: 1400, source: 'demo' },
  currency: 'USD',
  prediction: 4,
  reveal: 'immediate',
  items: [
    {
      question: 'How do I reset my VPN password?',
      treatment:
        'Go to **id.acme.example → Security → VPN** and choose *Reset password*. You will get a code by SMS. The new password must be 14+ characters and syncs to the VPN within 10 minutes.',
      placebo:
        'Usually you can reset a VPN password from your company’s identity or IT self-service portal. If you can’t find it, contact your IT helpdesk; they can reset it after verifying your identity.',
    },
    {
      question: 'Can I expense a monitor for working from home?',
      treatment:
        'Yes, once every 3 years, up to $250. File it under **Home office equipment** in Expensify with the receipt. Manager approval is required above $150.',
      placebo:
        'Many companies allow home-office equipment expenses, but limits vary. Check your expense policy or ask your manager or finance team before buying.',
    },
    {
      question: 'What is the deadline for submitting travel expenses?',
      treatment:
        'Travel expenses must be submitted within 30 days of the trip ending. Late claims need a written exception from your VP.',
      placebo:
        'Most policies require travel expenses within 30 to 60 days. Submit as soon as possible and keep all receipts; late claims may be rejected.',
    },
    {
      question: 'Summarize this in one line: "Q3 revenue grew 12% while costs grew 3%, mainly from cloud spend."',
      treatment: 'Q3 revenue rose 12% against 3% cost growth, with cloud spend the main cost driver.',
      placebo: 'Revenue grew 12% in Q3 while costs rose only 3%, mostly due to cloud spending.',
    },
    {
      question: 'How many vacation days do new hires get?',
      treatment:
        'New hires get 15 days of paid vacation per year, prorated in the first year, plus 2 floating holidays.',
      placebo:
        'I don’t have access to your company’s policy. Vacation for new hires is commonly 10 to 20 days; check your offer letter or the HR handbook.',
    },
  ],
};
