// homeBeta — Ledrix Home is free while in beta (owner 2026-12-08, TestFlight readiness: "do 2 through 4"). With
// LEDRIX_HOME_BETA=1 every signed-in home reads as on (source 'beta'), checkout refuses, and the subscribe page says so;
// nothing is charged and no Stripe page opens. Unset at launch, when the live prices go in, and billing works as before.
export const homeBeta = (): boolean => process.env.LEDRIX_HOME_BETA === '1';
