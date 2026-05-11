import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import { CheckCircle, Flame, Mail, Map, MapPin, Phone } from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, Vibration, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// CONFIGURATION
const BACKEND_URL = "http://192.168.100.6:3000";

/**
 * [FYP NOTE: Module 3 - Disaster Response Screen]
 * This screen handles the automatic broadcasting of location and notifications
 * when a Disaster SOS (Fire, Earthquake, Flood) is manually triggered.
 */
export default function DisasterAlert() {
    const router = useRouter();
    const auth = getAuth();

    // --- UI & STATE MANAGEMENT ---
    const [countdown, setCountdown] = useState(5);           // Countdown before alert is sent
    const [isActivated, setIsActivated] = useState(false);   // Is the alert currently active?
    const [loading, setLoading] = useState(false);           // API loading state
    const [isLiveOnMap, setIsLiveOnMap] = useState(false);   // Confirmed sync with backend map

    // Locks to prevent multiple triggers/api calls
    const isProcessingTrigger = useRef(false);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // [FYP NOTE: The 5-Second Grace Period]
    // On mount, we start a countdown. If the user presses "Cancel" within 5 seconds,
    // the alert is aborted. This prevents false alarms.
    useEffect(() => {
        if (countdown > 0 && !isActivated) {
            timerRef.current = setTimeout(() => {
                setCountdown((prev) => prev - 1);
                Vibration.vibrate(100); // Small pulse feedback
            }, 1000);
        } 
        else if (countdown === 0 && !isActivated) {
            // Countdown finished: Cleanup timer and launch the alert
            if (timerRef.current) {
                clearTimeout(timerRef.current);
                timerRef.current = null;
            }
            if (!isProcessingTrigger.current) {
                setIsActivated(true);
                triggerDisasterFlow();
            }
        }

        // Cleanup function for unmount
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, [countdown, isActivated]);

    // Aborts the emergency process
    const handleCancel = () => {
        if (timerRef.current) clearTimeout(timerRef.current);
        Vibration.cancel();
        router.replace("/home");
    };

    /**
     * [FYP NOTE: The CORE DISASTER LOGIC]
     * This function executes the critical actions: capturing GPS and notifying backend.
     */
    const triggerDisasterFlow = async () => {
        if (isProcessingTrigger.current) return; // Prevent double taps/duplicates

        isProcessingTrigger.current = true;
        setLoading(true);

        console.log("🔥 Disaster SOS Module Active: Synchronizing Backend...");

        try {
            const user = auth.currentUser;
            if (!user) return;

            // --- STEP 1: CAPTURE GPS LOCATION ---
            // Requesting high accuracy as it is critical in a disaster.
            let { status } = await Location.requestForegroundPermissionsAsync();
            let coords = { lat: 24.8607, long: 67.0011 }; // Karachi Center (default backup)

            if (status === "granted") {
                const location = await Location.getCurrentPositionAsync({
                    accuracy: Location.Accuracy.High,
                });
                coords = {
                    lat: location.coords.latitude,
                    long: location.coords.longitude,
                };
            }

            // --- STEP 2: NOTIFY BACKEND SERVER ---
            // [FYP NOTE: Contextual Alerts]
            // We specifically tag the 'type' as "Disaster". This allows the backend to:
            // 1. Mark the location on the Civil Defense map.
            // 2. Send an Email template that says "Disaster" instead of "Theft".
            const response = await fetch(`${BACKEND_URL}/api/sos/trigger`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    userId: user.uid,
                    type: "Disaster SOS (Fire/Flood/Earthquake)", // Module 3 tag
                    location: coords,
                    status: "active",
                    timestamp: new Date().toISOString(),
                }),
            });

            const data = await response.json();
            if (data.success) {
                setIsLiveOnMap(true);
                // Long distinct vibration pattern to confirm sync
                Vibration.vibrate([500, 200, 500, 200]); 
                console.log("Module 3: Sync Successful with backend map.");
            }
        } catch (error) {
            console.log("❌ Disaster SOS Error:", error);
            isProcessingTrigger.current = false; // Allow retry on failure
            Alert.alert("Sync Error", "Could not broadcast disaster alert. Try again.");
        } finally {
            setLoading(false);
        }
    };

    // Standard function to mark the alert as resolved on the backend
    const handleEndEmergency = async () => {
        Vibration.vibrate(100);
        try {
            const user = auth.currentUser;
            if (user) {
                await fetch(`${BACKEND_URL}/api/sos/end`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ userId: user.uid }),
                });
            }
            router.replace("/home");
        } catch (error) {
            router.replace("/home");
        }
    };

// --- SCREEN 1: DISASTER COUNTDOWN OVERLAY ---
  // [FYP NOTE: Consistent UX]
  // We match the TheftAlert layout but use the Disaster Orange (#f97316) 
  // to signify the specific emergency type.
  if (!isActivated) {
    return (
      <View style={[styles.countdownContainer, { backgroundColor: "#f97316" }]}>
        {/* Large Countdown Number */}
        <Text style={styles.timerNumber}>{countdown}</Text>
        
        {/* Emergency Title */}
        <Text style={styles.timerTitle}>Disaster SOS Activating</Text>
        
        {/* Subtext explaining the module */}
        <Text style={styles.timerSub}>Fire • Earthquake • Flood</Text>
        
        {/* The Standardized Cancel Button */}
        <TouchableOpacity 
          style={styles.cancelBtn} 
          onPress={handleCancel}
          activeOpacity={0.7}
        >
          <Text style={[styles.cancelBtnText, { color: "#f97316" }]}>Cancel Alert</Text>
        </TouchableOpacity>
      </View>
    );
  }

    // --- SCREEN PART 2: ACTIVE STATUS (Disaster Live Broadcast Mode) ---
    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
            <ScrollView contentContainerStyle={styles.scrollContent}>
                
                {/* Visual Header */}
                <View style={styles.alertHeader}>
                    <Flame size={70} color="#f97316" />
                    <Text style={styles.alertTitle}>Disaster SOS ACTIVE</Text>
                    <View style={styles.subTextContainer}>
                        <Text style={[styles.alertSub, isLiveOnMap && { color: "#22c55e" }]}>
                            {isLiveOnMap ? "● Broadcasting to Civil Defense Map" : "Synchronizing Disaster Data..."}
                        </Text>
                    </View>
                </View>

                {/* --- MODULE 3: ACTIVE ACTIONS --- */}
                <View style={styles.cardContainer}>
                    {/* Location sharing indicator */}
                    <View style={styles.statusItem}>
                        <View style={[styles.iconCircle, { backgroundColor: "rgba(249, 115, 22, 0.2)" }]}>
                            <MapPin size={24} color="#f97316" />
                        </View>
                        <View style={styles.statusTextContainer}>
                            <Text style={styles.statusTitle}>Live GPS Shared</Text>
                            <Text style={styles.statusSubText}>Tracking active for Civil Defense</Text>
                        </View>
                        {isLiveOnMap ? <CheckCircle size={20} color="#22c55e" /> : <ActivityIndicator size="small" color="#94a3b8" />}
                    </View>

                    {/* Email notification indicator */}
                    <View style={styles.statusItem}>
                        <View style={[styles.iconCircle, { backgroundColor: "rgba(249, 115, 22, 0.2)" }]}>
                            <Mail size={24} color="#f97316" />
                        </View>
                        <View style={styles.statusTextContainer}>
                            <Text style={styles.statusTitle}>Emergency Dispatched</Text>
                            <Text style={styles.statusSubText}>Disaster alert sent to contacts</Text>
                        </View>
                        <CheckCircle size={20} color="#22c55e" />
                    </View>
                </View>

                {/* FYP BEAUTIFICATION: Added a link to the map for user */}
                <TouchableOpacity style={[styles.callButton, { backgroundColor: "#f97316", marginBottom: 15 }]} onPress={() => router.push("/map")}>
                    <Map size={20} color="#fff" />
                    <Text style={styles.buttonText}>View Live Map</Text>
                </TouchableOpacity>

                {/* Critical Direct-Call Button for Disaster */}
                <TouchableOpacity style={styles.callButton} onPress={() => Alert.alert("Emergency", "Connecting to Fire Dept (16)...")}>
                    <Phone size={20} color="#fff" />
                    <Text style={styles.buttonText}>Call Fire Dept (16)</Text>
                </TouchableOpacity>

                {/* Resolve button */}
                <TouchableOpacity style={styles.endButton} onPress={handleEndEmergency}>
                    <Text style={styles.endButtonText}>✕ I am Safe / End Alert</Text>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    countdownContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
    timerNumber: { fontSize: 130, fontWeight: "900", color: "#fff" },
    timerTitle: { fontSize: 26, fontWeight: "bold", color: "#fff", marginTop: 20 },
    timerSub: { fontSize: 16, color: "rgba(255,255,255,0.8)", marginBottom: 50 },
    cancelBtn: { backgroundColor: "#fff", paddingVertical: 18, paddingHorizontal: 40, borderRadius: 15, width: '80%', alignItems: 'center' },
    cancelBtnText: { fontWeight: "bold", fontSize: 18, letterSpacing: 1 },
    
    container: { flex: 1, backgroundColor: "#0f172a" },
    scrollContent: { padding: 25, alignItems: "center" },
    alertHeader: { alignItems: "center", marginVertical: 35 },
    alertTitle: { color: "#fff", fontSize: 30, fontWeight: "900", marginTop: 15 },
    subTextContainer: { height: 35, justifyContent: "center" },
    alertSub: { color: "#94a3b8", fontSize: 16, fontWeight: '500' },
    cardContainer: { width: "100%", marginBottom: 35 },
    statusItem: { flexDirection: "row", backgroundColor: "rgba(255,255,255,0.03)", padding: 18, borderRadius: 20, alignItems: "center", marginBottom: 15, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" },
    iconCircle: { width: 55, height: 55, borderRadius: 27.5, justifyContent: "center", alignItems: "center" },
    statusTextContainer: { flex: 1, marginLeft: 15 },
    statusTitle: { color: "#fff", fontSize: 17, fontWeight: "bold" },
    statusSubText: { color: "#94a3b8", fontSize: 13, marginTop: 2 },
    callButton: { backgroundColor: "#ef4444", flexDirection: "row", width: "100%", padding: 20, borderRadius: 15, justifyContent: "center", alignItems: "center", elevation: 5 },
    buttonText: { color: "#fff", fontWeight: "bold", fontSize: 16, marginLeft: 10, letterSpacing: 1 },
    endButton: { width: "100%", padding: 18, borderRadius: 15, borderWidth: 1, borderColor: "#334155", alignItems: "center", marginTop: 25 },
    endButtonText: { color: "#94a3b8", fontWeight: "bold", fontSize: 15 },
});