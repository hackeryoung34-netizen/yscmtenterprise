import React, { useMemo, useState } from "react";
import {
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";

type Tab = "Home" | "Dial" | "Wallet" | "Activity" | "Profile";

const NAV: { key: Tab; glyph: string }[] = [
  { key: "Home", glyph: "⌂" },
  { key: "Dial", glyph: "▦" },
  { key: "Wallet", glyph: "◈" },
  { key: "Activity", glyph: "◷" },
  { key: "Profile", glyph: "◎" },
];

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

export default function App() {
  const [tab, setTab] = useState<Tab>("Home");
  const [number, setNumber] = useState("");
  const formattedNumber = useMemo(() => number ? number : "Enter Nigerian number", [number]);

  const appendDigit = (digit: string) => setNumber((current) => (current + digit).slice(0, 16));
  const removeDigit = () => setNumber((current) => current.slice(0, -1));

  return (
    <SafeAreaView style={styles.safe}>
      <ExpoStatusBar style="dark" />
      <StatusBar barStyle="dark-content" backgroundColor="#F4F8FC" />
      <View style={styles.shell}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.logo}><Text style={styles.logoGlyph}>↗</Text></View>
            <View>
              <Text style={styles.brand}>YSCMT <Text style={styles.brandAccent}>CALLER</Text></Text>
              <Text style={styles.tagline}>CALL NIGERIA FROM ANYWHERE</Text>
            </View>
          </View>
          <TouchableOpacity accessibilityRole="button" style={styles.avatar} onPress={() => setTab("Profile")}>
            <Text style={styles.avatarText}>G</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {tab === "Home" && (
            <>
              <View style={styles.hero}>
                <View style={styles.eyebrow}><View style={styles.liveDot} /><Text style={styles.eyebrowText}>YOUR CONNECTION TO NIGERIA</Text></View>
                <Text style={styles.heroTitle}>Nigeria is just{"\n"}a call away.</Text>
                <Text style={styles.heroCopy}>Stay close to family, friends and business — wherever life takes you.</Text>
                <TouchableOpacity style={styles.primaryButton} onPress={() => setTab("Dial")}>
                  <Text style={styles.primaryButtonText}>Open dial pad  →</Text>
                </TouchableOpacity>
                <Text style={styles.heroFoot}>Calling service setup is in progress. Calls are not active yet.</Text>
                <View style={styles.orbitOne} /><View style={styles.orbitTwo} />
              </View>

              <View style={styles.rateCard}>
                <View><Text style={styles.cardLabel}>PLANNED NIGERIA CALL RATE</Text><Text style={styles.rate}>₦13.75<Text style={styles.perMin}> / min</Text></Text><Text style={styles.muted}>Target rate · VAT inclusive, subject to carrier confirmation</Text></View>
                <View style={styles.rateIcon}><Text style={styles.rateIconText}>₦</Text></View>
              </View>

              <Text style={styles.sectionTitle}>Stay connected, simply.</Text>
              <View style={styles.featureGrid}>
                <Feature icon="☎" title="Affordable calls" body="A clear, transparent target rate for Nigerian networks." />
                <Feature icon="✳" title="App-to-app" body="Free calls between verified YSCMT Caller users, once enabled." />
                <Feature icon="▤" title="Messages" body="Keep conversations together in one place." />
                <Feature icon="⌁" title="Your account" body="Manage your profile, balance and call history securely." />
              </View>

              <View style={styles.notice}>
                <Text style={styles.noticeTitle}>Built with privacy in mind</Text>
                <Text style={styles.noticeCopy}>Your account, identity documents and payment details will be protected by server-side security controls. KYC and payments will only be enabled after the providers and compliance process are approved.</Text>
              </View>
            </>
          )}

          {tab === "Dial" && (
            <View style={styles.panel}>
              <Text style={styles.panelEyebrow}>CALL NIGERIA</Text>
              <Text style={styles.sectionTitle}>Dial a number</Text>
              <Text style={styles.muted}>Choose a Nigerian number with country code +234.</Text>
              <View style={styles.numberDisplay}><Text style={[styles.numberText, !number && styles.placeholder]}>{formattedNumber}</Text><TouchableOpacity onPress={removeDigit}><Text style={styles.deleteKey}>⌫</Text></TouchableOpacity></View>
              <View style={styles.keypad}>{KEYS.map((key) => <TouchableOpacity key={key} style={styles.key} onPress={() => appendDigit(key)}><Text style={styles.keyText}>{key}</Text></TouchableOpacity>)}</View>
              <TouchableOpacity disabled style={[styles.callButton, styles.disabledButton]}><Text style={styles.callButtonText}>☎  Calling setup not connected</Text></TouchableOpacity>
              <Text style={styles.centerNote}>No calls or charges can be made from this foundation build.</Text>
            </View>
          )}

          {tab === "Wallet" && (
            <View style={styles.panel}>
              <Text style={styles.panelEyebrow}>YOUR WALLET</Text>
              <Text style={styles.sectionTitle}>Call credit</Text>
              <View style={styles.walletCard}><Text style={styles.walletLabel}>AVAILABLE BALANCE</Text><Text style={styles.walletAmount}>₦0.00</Text><Text style={styles.walletHint}>Wallet is not connected to payments yet.</Text></View>
              <View style={styles.notice}><Text style={styles.noticeTitle}>Secure top-ups are coming</Text><Text style={styles.noticeCopy}>Payments will be activated only after a dedicated payment integration, webhook verification, refund handling and reconciliation checks are complete.</Text></View>
            </View>
          )}

          {tab === "Activity" && (
            <View style={styles.panel}>
              <Text style={styles.panelEyebrow}>YOUR ACCOUNT</Text>
              <Text style={styles.sectionTitle}>Recent activity</Text>
              <View style={styles.emptyState}><Text style={styles.emptyGlyph}>◷</Text><Text style={styles.emptyTitle}>Nothing here yet</Text><Text style={styles.muted}>Your completed calls and messages will appear here after the service launches.</Text></View>
            </View>
          )}

          {tab === "Profile" && (
            <View style={styles.panel}>
              <Text style={styles.panelEyebrow}>ACCOUNT & SECURITY</Text>
              <Text style={styles.sectionTitle}>Your profile</Text>
              <View style={styles.profileCard}><View style={styles.profileAvatar}><Text style={styles.profileAvatarText}>G</Text></View><View><Text style={styles.profileName}>Guest account</Text><Text style={styles.muted}>Not signed in</Text></View></View>
              {["Sign in or create account", "Identity verification (KYC)", "Notification settings", "Privacy & security", "Help and support"].map((item) => <View key={item} style={styles.menuItem}><Text style={styles.menuText}>{item}</Text><Text style={styles.menuArrow}>›</Text></View>)}
              <Text style={styles.centerNote}>Account registration will be connected to the secure backend in a later build.</Text>
            </View>
          )}

          <Text style={styles.footer}>YSCMT CALLER · A YSCMT ENTERPRISE PRODUCT</Text>
        </ScrollView>

        <View style={styles.bottomNav}>{NAV.map((item) => <TouchableOpacity key={item.key} style={styles.navItem} onPress={() => setTab(item.key)}><Text style={[styles.navGlyph, tab === item.key && styles.navActive]}>{item.glyph}</Text><Text style={[styles.navLabel, tab === item.key && styles.navLabelActive]}>{item.key}</Text></TouchableOpacity>)}</View>
      </View>
    </SafeAreaView>
  );
}

function Feature({ icon, title, body }: { icon: string; title: string; body: string }) {
  return <View style={styles.feature}><Text style={styles.featureIcon}>{icon}</Text><Text style={styles.featureTitle}>{title}</Text><Text style={styles.featureBody}>{body}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F4F8FC" },
  shell: { flex: 1, width: "100%", maxWidth: 760, alignSelf: "center", backgroundColor: "#F4F8FC" },
  header: { height: 76, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "#E4ECF3", backgroundColor: "#FFFFFF" },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: { width: 42, height: 42, borderRadius: 14, backgroundColor: "#071A2B", alignItems: "center", justifyContent: "center" },
  logoGlyph: { color: "#39D6A0", fontSize: 26, fontWeight: "900" },
  brand: { color: "#071A2B", fontSize: 16, fontWeight: "900", letterSpacing: 1.1 },
  brandAccent: { color: "#079B73" },
  tagline: { color: "#8292A3", fontSize: 8, fontWeight: "800", letterSpacing: 1.1, marginTop: 3 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#E5F5EF", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#087B5B", fontWeight: "900" },
  content: { padding: 18, paddingBottom: 32, gap: 18 },
  hero: { backgroundColor: "#071A2B", borderRadius: 26, padding: 24, overflow: "hidden", minHeight: 310, justifyContent: "center" },
  eyebrow: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 18 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#39D6A0" },
  eyebrowText: { color: "#8EDCC4", fontSize: 9, fontWeight: "900", letterSpacing: 1.5 },
  heroTitle: { color: "#FFFFFF", fontSize: 39, lineHeight: 43, fontWeight: "900", letterSpacing: -1.5, maxWidth: 330 },
  heroCopy: { color: "#B6C6D4", fontSize: 14, lineHeight: 21, marginTop: 12, maxWidth: 330 },
  primaryButton: { alignSelf: "flex-start", backgroundColor: "#39D6A0", borderRadius: 14, paddingHorizontal: 18, paddingVertical: 13, marginTop: 20 },
  primaryButtonText: { color: "#05291F", fontSize: 13, fontWeight: "900" },
  heroFoot: { color: "#9AABBA", fontSize: 10, marginTop: 12, maxWidth: 300 },
  orbitOne: { position: "absolute", width: 210, height: 210, borderRadius: 110, borderWidth: 1, borderColor: "#24445B", right: -75, top: 10 },
  orbitTwo: { position: "absolute", width: 145, height: 145, borderRadius: 80, borderWidth: 1, borderColor: "#31536A", right: -43, top: 43 },
  rateCard: { backgroundColor: "#FFFFFF", borderRadius: 20, borderWidth: 1, borderColor: "#E5EDF4", padding: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardLabel: { color: "#8091A2", fontSize: 9, fontWeight: "900", letterSpacing: 1.1 },
  rate: { color: "#071A2B", fontSize: 30, fontWeight: "900", marginTop: 5 },
  perMin: { color: "#8392A0", fontSize: 13, fontWeight: "600" },
  muted: { color: "#8392A0", fontSize: 12, lineHeight: 18 },
  rateIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: "#E6F8F1", alignItems: "center", justifyContent: "center" },
  rateIconText: { color: "#07815E", fontSize: 24, fontWeight: "900" },
  sectionTitle: { color: "#071A2B", fontSize: 23, fontWeight: "900", letterSpacing: -0.6, marginTop: 4 },
  featureGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  feature: { backgroundColor: "#FFFFFF", borderRadius: 18, borderWidth: 1, borderColor: "#E5EDF4", padding: 15, width: "48%", minHeight: 145, flexGrow: 1, flexBasis: "44%" },
  featureIcon: { color: "#079B73", fontSize: 22, marginBottom: 10 },
  featureTitle: { color: "#10283B", fontWeight: "900", fontSize: 13 },
  featureBody: { color: "#8191A1", fontSize: 11, lineHeight: 16, marginTop: 6 },
  notice: { backgroundColor: "#EAF5F2", borderRadius: 18, padding: 17, borderWidth: 1, borderColor: "#D4EDE4" },
  noticeTitle: { color: "#075D48", fontSize: 13, fontWeight: "900", marginBottom: 6 },
  noticeCopy: { color: "#426E62", fontSize: 11, lineHeight: 17 },
  panel: { backgroundColor: "#FFFFFF", borderRadius: 22, borderWidth: 1, borderColor: "#E5EDF4", padding: 20, gap: 15, minHeight: 450 },
  panelEyebrow: { color: "#079B73", fontSize: 9, fontWeight: "900", letterSpacing: 1.5 },
  numberDisplay: { minHeight: 66, borderBottomWidth: 1, borderBottomColor: "#E6EDF3", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  numberText: { color: "#071A2B", fontSize: 20, fontWeight: "800" },
  placeholder: { color: "#A4B0BB", fontWeight: "500", fontSize: 15 },
  deleteKey: { color: "#718394", fontSize: 23, padding: 8 },
  keypad: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10, paddingVertical: 8 },
  key: { width: "29%", height: 54, borderRadius: 16, backgroundColor: "#F1F6FA", alignItems: "center", justifyContent: "center" },
  keyText: { color: "#10283B", fontSize: 20, fontWeight: "700" },
  callButton: { backgroundColor: "#0BA477", borderRadius: 15, alignItems: "center", padding: 16 },
  disabledButton: { backgroundColor: "#B8C7C2" },
  callButtonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "900" },
  centerNote: { color: "#8795A3", textAlign: "center", fontSize: 10, lineHeight: 16, marginTop: 8 },
  walletCard: { backgroundColor: "#071A2B", borderRadius: 20, padding: 22, marginTop: 5 },
  walletLabel: { color: "#9BB3C5", fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  walletAmount: { color: "#FFFFFF", fontSize: 38, fontWeight: "900", marginTop: 10 },
  walletHint: { color: "#A9BCCB", fontSize: 11, marginTop: 5 },
  emptyState: { alignItems: "center", justifyContent: "center", paddingVertical: 70, gap: 10 },
  emptyGlyph: { color: "#079B73", fontSize: 40 },
  emptyTitle: { color: "#10283B", fontSize: 15, fontWeight: "900" },
  profileCard: { flexDirection: "row", alignItems: "center", gap: 13, paddingVertical: 12 },
  profileAvatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: "#E4F6EF", alignItems: "center", justifyContent: "center" },
  profileAvatarText: { color: "#07815E", fontSize: 21, fontWeight: "900" },
  profileName: { color: "#10283B", fontSize: 14, fontWeight: "900", marginBottom: 3 },
  menuItem: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 16, borderTopWidth: 1, borderTopColor: "#EDF1F5" },
  menuText: { color: "#284154", fontSize: 13, fontWeight: "700" },
  menuArrow: { color: "#93A2AF", fontSize: 23 },
  footer: { color: "#A0ACB7", fontSize: 9, textAlign: "center", letterSpacing: 1, fontWeight: "800", paddingVertical: 10 },
  bottomNav: { height: 68, flexDirection: "row", alignItems: "center", justifyContent: "space-around", borderTopWidth: 1, borderTopColor: "#E4ECF3", backgroundColor: "#FFFFFF", paddingHorizontal: 4 },
  navItem: { alignItems: "center", justifyContent: "center", gap: 3, minWidth: 54 },
  navGlyph: { color: "#9AA8B4", fontSize: 22, fontWeight: "700" },
  navActive: { color: "#079B73" },
  navLabel: { color: "#99A6B2", fontSize: 9, fontWeight: "700" },
  navLabelActive: { color: "#087B5B" }
});