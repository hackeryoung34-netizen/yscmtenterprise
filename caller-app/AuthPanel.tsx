import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  Platform,
  View,
} from "react-native";
import { getCallerAuth } from "./auth-client";

type Mode = "sign-in" | "sign-up" | "verify";

type SessionUser = {
  name?: string | null;
  email?: string | null;
};

export function AuthPanel() {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [user, setUser] = useState<SessionUser | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refreshSession = async () => {
    const auth: any = getCallerAuth();
    const result = await auth.getSession();
    setUser(result?.data?.user ?? null);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const auth: any = getCallerAuth();
        const result = await auth.getSession();
        if (active) setUser(result?.data?.user ?? null);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load account status.");
      }
    })();
    return () => { active = false; };
  }, []);

  const submit = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const auth: any = getCallerAuth();
      if (mode === "sign-up") {
        await auth.signUp.email({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        });
        setMode("verify");
        setMessage("We sent a verification code to your email. Enter it below to activate your account.");
      } else if (mode === "verify") {
        await auth.emailOtp.verifyEmail({
          email: email.trim().toLowerCase(),
          otp: otp.trim(),
        });
        await refreshSession();
        setMessage("Your email is verified. Your account is now signed in.");
      } else {
        await auth.signIn.email({
          email: email.trim().toLowerCase(),
          password,
          rememberMe: true,
        });
        await refreshSession();
        setMessage("You are signed in securely.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const auth: any = getCallerAuth();
      await auth.emailOtp.sendVerificationOtp({
        email: email.trim().toLowerCase(),
        type: "email-verification",
      });
      setMessage("A new verification code has been sent.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to resend the verification code.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const auth: any = getCallerAuth();
      await auth.signOut();
      setUser(null);
      setPassword("");
      setOtp("");
      setMode("sign-in");
      setMessage("You have signed out.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to sign out.");
    } finally {
      setBusy(false);
    }
  };

  if (Platform.OS !== "web") {
    return (
      <View style={styles.card}>
        <Text style={styles.eyebrow}>SECURE YSCMT CALLER ACCOUNT</Text>
        <Text style={styles.heading}>Mobile sign-in is being prepared</Text>
        <Text style={styles.footnote}>Email sign-in is currently available only on the web build. Native secure session storage must be connected before enabling sign-in in the iOS or Android app.</Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>SECURE YSCMT CALLER ACCOUNT</Text>
      {user ? (
        <>
          <Text style={styles.heading}>You are signed in</Text>
          <Text style={styles.identity}>{user.name || "YSCMT Caller member"}</Text>
          <Text style={styles.muted}>{user.email || ""}</Text>
          <TouchableOpacity disabled={busy} style={styles.secondaryButton} onPress={signOut}>
            {busy ? <ActivityIndicator color="#087B5B" /> : <Text style={styles.secondaryText}>Sign out</Text>}
          </TouchableOpacity>
        </>
      ) : (
        <>
          <Text style={styles.heading}>
            {mode === "sign-up" ? "Create your account" : mode === "verify" ? "Verify your email" : "Sign in to YSCMT CALLER"}
          </Text>
          {mode === "sign-up" && (
            <TextInput
              accessibilityLabel="Full name"
              autoCapitalize="words"
              value={name}
              onChangeText={setName}
              placeholder="Full name"
              style={styles.input}
            />
          )}
          <TextInput
            accessibilityLabel="Email address"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            placeholder="Email address"
            editable={mode !== "verify"}
            style={styles.input}
          />
          {mode !== "verify" ? (
            <TextInput
              accessibilityLabel="Password"
              autoCapitalize="none"
              autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              style={styles.input}
            />
          ) : (
            <TextInput
              accessibilityLabel="Email verification code"
              keyboardType="number-pad"
              value={otp}
              onChangeText={(value) => setOtp(value.replace(/\\D/g, "").slice(0, 8))}
              placeholder="Email verification code"
              style={styles.input}
            />
          )}
          <TouchableOpacity
            disabled={busy || !email.trim() || (mode === "sign-up" && (!name.trim() || password.length < 8)) || (mode === "sign-in" && !password) || (mode === "verify" && !otp.trim())}
            style={[styles.primaryButton, (busy || !email.trim() || (mode === "sign-up" && (!name.trim() || password.length < 8)) || (mode === "sign-in" && !password) || (mode === "verify" && !otp.trim())) && styles.disabledButton]}
            onPress={submit}
          >
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>{mode === "sign-up" ? "Create account" : mode === "verify" ? "Verify email" : "Sign in"}</Text>}
          </TouchableOpacity>
          {mode === "verify" && (
            <TouchableOpacity disabled={busy} onPress={resendCode} style={styles.textButton}>
              <Text style={styles.linkText}>Resend verification code</Text>
            </TouchableOpacity>
          )}
          {mode !== "verify" && (
            <TouchableOpacity disabled={busy} onPress={() => { setError(""); setMessage(""); setMode(mode === "sign-in" ? "sign-up" : "sign-in"); }} style={styles.textButton}>
              <Text style={styles.linkText}>{mode === "sign-in" ? "New here? Create an account" : "Already registered? Sign in"}</Text>
            </TouchableOpacity>
          )}
        </>
      )}
      {!!message && <Text accessibilityRole="text" style={styles.success}>{message}</Text>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <Text style={styles.footnote}>Email verification is required. Calling, wallet funding and identity checks remain unavailable until their separate secure services are approved and connected.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: "#F7FAFC", borderWidth: 1, borderColor: "#E2EAF1", borderRadius: 18, padding: 16, gap: 11 },
  eyebrow: { color: "#07815E", fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  heading: { color: "#071A2B", fontSize: 18, fontWeight: "900" },
  identity: { color: "#10283B", fontSize: 14, fontWeight: "800" },
  muted: { color: "#8392A0", fontSize: 12 },
  input: { minHeight: 48, borderWidth: 1, borderColor: "#DCE6EE", borderRadius: 12, paddingHorizontal: 13, color: "#10283B", backgroundColor: "#FFFFFF", fontSize: 13 },
  primaryButton: { minHeight: 48, borderRadius: 12, backgroundColor: "#087B5B", alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  disabledButton: { opacity: 0.45 },
  primaryText: { color: "#FFFFFF", fontWeight: "900", fontSize: 13 },
  secondaryButton: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: "#BBDCCE", alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  secondaryText: { color: "#087B5B", fontWeight: "800", fontSize: 13 },
  textButton: { alignSelf: "center", paddingVertical: 7, paddingHorizontal: 8 },
  linkText: { color: "#087B5B", fontWeight: "800", fontSize: 12 },
  success: { color: "#087B5B", fontSize: 11, lineHeight: 16 },
  error: { color: "#B42318", fontSize: 11, lineHeight: 16 },
  footnote: { color: "#8191A1", fontSize: 10, lineHeight: 15, marginTop: 4 },
});
