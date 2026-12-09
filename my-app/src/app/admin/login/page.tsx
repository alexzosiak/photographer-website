"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "./page.module.scss";

export default function AdminLoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) return;
    setPending(true);
    setError('');
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = await res.json();
      if (!res.ok) {
        setError(result.error || 'Unable to sign in. Please try again.');
        return;
      }
      setPassword('');
      router.push("/admin");
      router.refresh();
    } catch {
      setError('Unable to connect. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={styles.page}>
      <div className={styles.panel}>
        <p className={styles.eyebrow}>Admin access</p>
        <h1 className={styles.title}>Login</h1>
        <p className={styles.text}>
          Enter the admin password to manage galleries and photo stories.
        </p>
        <Link href="/" className={styles.link}>
            Back to home
        </Link>

        <form className={styles.form} onSubmit={handleSubmit}>
          <label className={styles.field}>
            <span className={styles.label}>Password</span>
            <input
              className={styles.input}
              type="password"
              autoComplete="current-password"
              required
              maxLength={1024}
              disabled={pending}
              placeholder="Password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>

          <button className={styles.button} type="submit" disabled={pending}>
            {pending ? 'Signing in…' : 'Login'}
          </button>
        </form>

        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
    </section>
  );
}
