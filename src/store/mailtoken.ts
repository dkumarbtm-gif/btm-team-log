// The Microsoft permission to send mail (Mail.Send) is asked for only when an admin sends, and kept in
// memory for 50 minutes, for the same signed-in person only. Cleared on sign-out, on a change of user,
// and when Microsoft refuses it.
const LIFE = 50 * 60 * 1000;

export class TokenCache {
  private held: { uid: string; token: string; until: number } | null = null;
  constructor(private now: () => number = () => Date.now()) {}

  async get(uid: string, ask: () => Promise<string>): Promise<string> {
    if (this.held && this.held.uid === uid && this.held.until > this.now()) return this.held.token;
    const token = await ask();
    this.held = { uid, token, until: this.now() + LIFE };
    return token;
  }

  clear(): void {
    this.held = null;
  }
}
