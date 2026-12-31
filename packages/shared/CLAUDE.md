# shared

What this part does: it holds the wording, and the form of what the server and the page send each other.

- Other parts use it only through `src/index.ts`, its front door.
- Every word a person reads in the app stands in `src/wording.ts`, and nowhere else.
- It runs in the browser and on the server: nothing here needs Node.js, a screen or the network.
- Its checks: `node --test "packages/shared/test/*.test.ts"`
