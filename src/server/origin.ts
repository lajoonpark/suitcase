/**
 * Whether another website's page sent this. Its visitors would pay for it with
 * their own day's music, and a crowd of them could use up everyone's. A script
 * can say what it likes here, but it has no visitors to borrow.
 */
export function fromElsewhere(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin";
  const origin = req.headers.get("origin");
  if (!origin) return false;
  return !URL.canParse(origin) || new URL(origin).host !== req.headers.get("host");
}
