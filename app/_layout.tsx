import { useKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import { Stack, usePathname, useRouter } from "expo-router";
import { Accelerometer } from 'expo-sensors';
import * as TaskManager from 'expo-task-manager';
import { useEffect, useRef } from 'react';
import { Vibration } from 'react-native';
import { VolumeManager } from 'react-native-volume-manager';
import { auth } from "../firebaseConfig";

// --- BACKGROUND TASK CONFIGURATION ---
const BACKGROUND_TRACKING_TASK = 'background-tracking-task';

TaskManager.defineTask(BACKGROUND_TRACKING_TASK, async ({ data, error }: any) => {
  if (error) return;
});

export default function RootLayout() {
  // --- [FIX]: PREVENT SCREEN SLEEP ---
  // This keeps the hardware active for sensors even if the user isn't touching the screen
  useKeepAwake(); 

  const router = useRouter();
  const pathname = usePathname();
  
  const isNavigating = useRef(false); 
  const lastPress = useRef(0);         
  const pressCount = useRef(0);         

  /**
   * [SECTION 1: BACKGROUND LOCATION SHIELD]
   */
  useEffect(() => {
    const startBackgroundShield = async () => {
      if (!auth.currentUser) return; 

      try {
        const { status } = await Location.requestBackgroundPermissionsAsync();
        if (status === 'granted') {
          await Location.startLocationUpdatesAsync(BACKGROUND_TRACKING_TASK, {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 10000,
            distanceInterval: 10,
            foregroundService: {
              notificationTitle: "SafePulse Shield Active",
              notificationBody: "Monitoring for emergencies in the background.",
            },
          });
        }
      } catch (err) {
        console.log("Location Task Error:", err);
      }
    };
    startBackgroundShield();
  }, [auth.currentUser]); 

  /**
   * [SECTION 2: SENSOR LOGIC]
   */
  useEffect(() => {
    const disabledScreens = ["/", "/login", "/signup", "/index"];
    
    if (!auth.currentUser || disabledScreens.includes(pathname)) return; 

    // --- A. ACCIDENT DETECTION ---
    Accelerometer.setUpdateInterval(100);
    const accelSubscription = Accelerometer.addListener((data) => {
      if (!data) return;
      const { x, y, z } = data;
      const totalForce = Math.sqrt(x * x + y * y + z * z);

      if (totalForce > 4.5 && !isNavigating.current && pathname !== "/AccidentReport") { 
        isNavigating.current = true;
        Vibration.vibrate(500);
        router.replace("/AccidentReport");
        setTimeout(() => { isNavigating.current = false; }, 10000);
      }
    });

    // --- B. VOLUME STABILIZER (Performance Optimized) ---
    const volumeCheckInterval = setInterval(async () => {
      try {
        const current = await VolumeManager.getVolume();
        // Added showUI: false to stop the OS from fighting the app
        if (current.volume > 0.95) {
          await VolumeManager.setVolume(0.90, { type: 'music', showUI: false });
        } else if (current.volume < 0.05) {
          await VolumeManager.setVolume(0.10, { type: 'music', showUI: false });
        }
      } catch (e) {
        console.log("Volume Monitor Error:", e);
      }
    }, 1500);

    // --- C. THEFT SOS LISTENER ---
    const volSubscription = VolumeManager.addVolumeListener((result) => {
      const now = Date.now();
      
      const alertScreens = ["/TheftAlert", "/AccidentReport", "/DisasterAlert"];
      if (isNavigating.current || alertScreens.includes(pathname)) return;

      if (result.volume >= 0.97) {
        VolumeManager.setVolume(0.85, { type: 'music', showUI: false }); 
      } else if (result.volume <= 0.03) {
        VolumeManager.setVolume(0.15, { type: 'music', showUI: false });
      }

      if (now - lastPress.current < 2000) { 
        pressCount.current += 1;
      } else {
        pressCount.current = 1; 
      }
      
      lastPress.current = now;

      if (pressCount.current >= 4) {
        pressCount.current = 0;
        isNavigating.current = true;
        Vibration.vibrate([100, 200, 100, 200]); 
        router.replace("/TheftAlert");
        setTimeout(() => { isNavigating.current = false; }, 10000);
      }
    });

    return () => {
      clearInterval(volumeCheckInterval);
      accelSubscription.remove();
      volSubscription.remove();
    };
  }, [pathname, auth.currentUser]); 

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="home" />
      <Stack.Screen name="TheftAlert" />
      <Stack.Screen name="AccidentReport" />
      {/* --- [FIX]: REGISTER THE NEW DISASTER SCREEN --- */}
      <Stack.Screen name="DisasterAlert" /> 
      <Stack.Screen name="map" />
      <Stack.Screen name="TrustedContacts" />
      <Stack.Screen name="Profile" />
    </Stack>
  );
}