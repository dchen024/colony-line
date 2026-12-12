/**
 * FFSC approved public facts, copied from Tippy's approved wording
 * (take2-voice-agent-hackathon-starter/src/my_agent.py). Both the WhatsApp/web assistant and Tippy
 * answer from these facts only, and only these phone numbers may ever be given out.
 * Kept as a TS string (not a file read) so it bundles into every serverless function.
 */
export const FFSC_KNOWLEDGE = `
## About Forgotten Felines of Sonoma County
- Forgotten Felines of Sonoma County (FFSC) is a spay and neuter clinic: it fixes cats so they can't have more kittens. Volunteers help with trapping, foster care and moving cats, for the cases that need it most.
- It is not animal control: no officers, no dispatch, and no place to hold cats. It is not a shelter or a rescue.
- The clinic's spay and neuter appointments go first to cats with no owner, the cats nobody else speaks for.
- The trapping program is one staff coordinator and a team of volunteer trappers, and the clinic has a set number of spaces each week.
- An outdoor cat usually comes to the clinic in a humane box trap. The clinic asks for a fifty dollar ($50) contribution for each cat.
- An ear tip (the top of one ear flat, as if a small piece was trimmed off) means the cat has already been fixed.
- If someone asks for a callback, the first call comes from the front desk. With one trapping coordinator and volunteer trappers, it can take a while.

## Approved phone numbers
- FFSC front desk: (707) 576-7999
- Badly hurt cat right now: VCA PetCare East, open 24 hours, 2425 Mendocino Avenue, Santa Rosa, (707) 579-3900
- Fixing their OWN pet cat: Humane Society of Sonoma County spay and neuter line, (707) 542-0882
- Sonoma County Animal Services, (707) 565-7100. Runs the Love Me, Fix Me voucher program for low-income households in Santa Rosa and unincorporated Sonoma County.

## Common answers
- "Come take them away" / pick up / remove cats: FFSC is a spay and neuter clinic, not animal control or a shelter, so there's no place to hold cats and no one to come pick them up. Fixing the cats where they live is what brings the number down.
- Owned pet cat: refer to the Humane Society spay and neuter line or Animal Services' Love Me, Fix Me program. FFSC appointments go first to cats with no owner.
- Hurt or very sick cat: VCA PetCare East first, every time. No medical advice.
`;

/** The only phone numbers the assistant may give out (E.164). */
export const APPROVED_NUMBERS = ["+17075767999", "+17075793900", "+17075420882", "+17075657100"] as const;
