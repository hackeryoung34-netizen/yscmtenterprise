import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { callerAuth, getCallerAccessToken } from "../auth";

type AuthUser = {
  id: string;
  name?: string;
  email?: string;
  emailVerified?: boolean;
};

export default function AuthPanel() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [verificationPending, setVerificationPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refreshSession = useCallback(async () => {
    try {
      const result = await callerAuth.getSession();
      setUser((result?.data?.user as AuthUser | undefined) ?? null);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const connectCallerAccount = async () => {
    try {
      const token = await getCallerAccessToken();
      const response = await fetch("/api/caller/me", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        credentials: "same-origin",
      });
      if (!response.ok) {
        setNotice("Sign-in is complete. Your CALLER account services are still being connected.");
        return;
      }
      setNotice("Your YSCMT CALLER account is ready.");
    } catch {
      setNotice("Sign-in is complete. Account setup will finish when the CALLER API is deployed.");
    }
  };

  const submit = async () => {
    setError("");
    setNotice("");
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    if (mode === "signup") {
      if (!name.trim()) {
        setError("Enter your full name.");
        return;
      }
      if (password.length < 12 || password.length > 100 ||
          !/[a-z]/.test(password) || !/[A-Z]/.test(password) ||
          !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
        setError("Use 12–100 characters with uppercase, lowercase, a number and a symbol.");
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === "signup") {
        await callerAuth.signUp.email({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        });
        setVerificationPending(true);
        setNotice("We sent an email verification code. Enter it below to verify your email.");
      } else {
        await callerAuth.signIn.email({
          email: email.trim().toLowerCase(),
          password,
        });
        await refreshSession();
        await connectCallerAccount();
      }
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : "";
      const safeDetail = detail.replace(/[\\r\\n]+/g, " ").slice(0, 180);
      setError(mode === "signup"
        ? (safeDetail ? `Account creation failed: ${safeDetail}` : "We could not create your account. Please try again.")
        : (safeDetail ? `Sign-in failed: ${safeDetail}` : "Sign-in failed. Check your email and password, then try again."));
    } finally {
      setBusy(false);
    }
  };

  const verifyEmail = async () => {
    setError("");
    if (!/^\d{6,8}$/.test(otp.trim())) {
      setError("Enter the verification code from your email.");
      return;
    }
    setBusy(true);
    try {
      await callerAuth.emailOtp.verifyEmail({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      });
      setVerificationPending(false);
      await callerAuth.signIn.email({
        email: email.trim().toLowerCase(),
        password,
      });
      await refreshSession();
      await connectCallerAccount();
    } catch {
      setError("That verification code is invalid or expired. Request a new code and try again.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    setBusy(true);
    try {
      await callerAuth.signOut();
      setUser(null);
      setNotice("You have signed out.");
    } catch {
      setError("Unable to sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (Platform.OS !== "web") {
    return (
      <View style={{ backgroundColor: "#F1F6FA", padding: 16, borderRadius: 14 }}>
        <Text style={{ color: "#284154", fontWeight: "800" }}>Secure mobile sign-in</Text>
        <Text style={{ color: "#718394", fontSize: 12, lineHeight: 18, marginTop: 6 }}>
          Native iOS and Android sign-in will be enabled after secure device token storage is integrated.
        </Text>
      </View>
    );
  }

  if (user && !verificationPending) {
    return (
      <View style={{ backgroundColor: "#EAF5F2", padding: 16, borderRadius: 14, gap: 8 }}>
        <Text style={{ color: "#075D48", fontWeight: "900" }}>Signed in</Text>
        <Text style={{ color: "#284154", fontSize: 13 }}>{user.name || "YSCMT CALLER user"}</Text>
        <Text style={{ color: "#718394", fontSize: 12 }}>{user.email || ""}</Text>
        {!!notice && <Text style={{ color: "#426E62", fontSize: 12 }}>{notice}</Text>}
        <TouchableOpacity onPress={signOut} disabled={busy} style={{ padding: 12, backgroundColor: "#FFFFFF", borderRadius: 10, alignItems: "center" }}>
          <Text style={{ color: "#075D48", fontWeight: "800" }}>{busy ? "Please wait…" : "Sign out"}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const field = {
    backgroundColor: "#F4F8FC",
    borderWidth: 1,
    borderColor: "#E1EAF1",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: "#10283B",
    fontSize: 14,
  } as const;

  return (
    <View style={{ gap: 10, backgroundColor: "#F7FAFC", borderRadius: 16, padding: 15 }}>
      <Text style={{ color: "#10283B", fontSize: 16, fontWeight: "900" }}>
        {verificationPending ? "Verify your email" : mode === "signup" ? "Create your account" : "Sign in to YSCMT CALLER"}
      </Text>
      {!verificationPending && mode === "signup" && (
        <TextInput value={name} onChangeText={setName} placeholder="Full name" autoCapitalize="words" style={field} />
      )}
      <TextInput value={email} onChangeText={setEmail} placeholder="Email address" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} style={field} />
      {!verificationPending && (
        <TextInput value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry autoCapitalize="none" style={field} />
      )}
      {verificationPending && (
        <TextInput value={otp} onChangeText={setOtp} placeholder="Email verification code" keyboardType="number-pad" style={field} />
      )}
      {!!error && <Text accessibilityRole="alert" style={{ color: "#B42318", fontSize: 12 }}>{error}</Text>}
      {!!notice && <Text style={{ color: "#087B5B", fontSize: 12 }}>{notice}</Text>}
      <TouchableOpacity
        onPress={verificationPending ? verifyEmail : submit}
        disabled={busy}
        style={{ backgroundColor: "#079B73", borderRadius: 11, padding: 14, alignItems: "center" }}
      >
        {busy ? <ActivityIndicator color="#FFFFFF" /> : (
          <Text style={{ color: "#FFFFFF", fontWeight: "900" }}>
            {verificationPending ? "Verify email" : mode === "signup" ? "Create account" : "Sign in"}
          </Text>
        )}
      </TouchableOpacity>
      {!verificationPending && (
        <TouchableOpacity onPress={() => { setMode(mode === "signup" ? "signin" : "signup"); setError(""); setNotice(""); }}>
          <Text style={{ color: "#087B5B", textAlign: "center", fontSize: 12, fontWeight: "800" }}>
            {mode === "signup" ? "Already have an account? Sign in" : "New to YSCMT CALLER? Create account"}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
