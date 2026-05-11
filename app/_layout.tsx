import { Stack, useRouter, usePathname } from "expo-router";
import { useEffect, useRef } from 'react';
import { Accelerometer } from 'expo-sensors';
import { Vibration } from 'react-native';
import { VolumeManager } from 'react-native-volume-manager';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { auth } from "../firebaseConfig"; // 👈 Auth import lazmi hai

const BACKGROUND_TRACKING_TASK = 'background-tracking-task';

TaskManager.defineTask(BACKGROUND_TRACKING_TASK, async ({ data, error }: any) => {
  if (error) return;
});

export default function RootLayout() {
  const router = useRouter();
  const pathname = usePathname();
  
  const isNavigating = useRef(false);
  const lastPress = useRef(0);
  const pressCount = useRef(0);

  // --- FIX 1: Background Shield sirf tab chale jab user logged in ho ---
  useEffect(() => {
    const startBackgroundShield = async () => {
      // Agar user login nahi hai, toh background task start hi na ho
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
  }, [auth.currentUser]); // 👈 User login hote hi trigger hoga

  // --- FIX 2: Sensors sirf 'Home' ya 'Map' screen par kaam karein ---
  useEffect(() => {
    // Ye list un screens ki hai jahan sensors ko SO JANA chahiye (Login, Signup, etc.)
    const disabledScreens = ["/", "/login", "/signup", "/index"];
    
    // Agar user logged in nahi hai YA wo login/signup screen par hai, toh sensors mat chalao
    if (!auth.currentUser || disabledScreens.includes(pathname)) {
      console.log("Protection Paused: User on Auth Screen or Not Logged In");
      return; 
    }

    // --- ACCIDENT DETECTION ---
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

    // --- THEFT DETECTION ---
    const volSubscription = VolumeManager.addVolumeListener(() => {
      const now = Date.now();
      
      // Safety check for theft alert
      if (isNavigating.current || pathname === "/TheftAlert" || pathname === "/AccidentReport") return;

      if (now - lastPress.current < 800) {
        pressCount.current += 1;
      } else {
        pressCount.current = 1;
      }
      lastPress.current = now;

      if (pressCount.current >= 3) {
        pressCount.current = 0;
        isNavigating.current = true;
        Vibration.vibrate([100, 100, 100]);
        router.replace("/TheftAlert");
        setTimeout(() => { isNavigating.current = false; }, 10000);
      }
    });

    return () => {
      accelSubscription.remove();
      volSubscription.remove();
    };
  }, [pathname, auth.currentUser]); // 👈 Dono badalne par logic refresh hoga

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="home" />
      <Stack.Screen name="TheftAlert" />
      <Stack.Screen name="AccidentReport" />
      <Stack.Screen name="map" />
      <Stack.Screen name="TrustedContacts" />
      <Stack.Screen name="Profile" />
    </Stack>
  );
}