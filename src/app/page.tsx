
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type ParkingRecord = {
  id: string;
  mallName: string;
  floor: string;
  zone: string;
  bay: string;
  notes: string;
  parkedAt: string;
  completedAt?: string;
};

type ParkingRow = {
  id: string;
  user_id: string;
  mall_name: string;
  parking_floor: string;
  parking_zone: string;
  parking_bay: string;
  notes: string | null;
  parked_at: string;
  completed_at: string | null;
};

function convertParkingRow(row: ParkingRow): ParkingRecord {
  return {
    id: row.id,
    mallName: row.mall_name,
    floor: row.parking_floor,
    zone: row.parking_zone,
    bay: row.parking_bay,
    notes: row.notes ?? "",
    parkedAt: row.parked_at,
    completedAt: row.completed_at ?? undefined,
  };
}

export default function Home() {
  const [records, setRecords] = useState<ParkingRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const [mallName, setMallName] = useState("");
  const [floor, setFloor] = useState("");
  const [zone, setZone] = useState("");
  const [bay, setBay] = useState("");
  const [notes, setNotes] = useState("");

  const [error, setError] = useState("");

  async function handleLogout() {
  const { error } = await supabase.auth.signOut();

  if (error) {
    setError(error.message);
    return;
  }

  window.location.href = "/login";
  }

  // Load the logged-in user's parking records from Supabase.
  useEffect(() => {
  let active = true;

  async function loadRecords(id: string) {
    const { data, error } = await supabase
      .from("parking_sessions")
      .select("*")
      .eq("user_id", id)
      .order("parked_at", { ascending: false });

    if (!active) return;

    if (error) {
      setError(error.message);
      setRecords([]);
    } else {
      setRecords(
        (data ?? []).map((row) =>
          convertParkingRow(row as ParkingRow)
        )
      );
    }

    setLoaded(true);
  }

  async function loadSession() {
    const { data, error } = await supabase.auth.getSession();

    if (!active) return;

    if (error) {
      setError(error.message);
      setLoaded(true);
      return;
    }

    const session = data.session;

    setUserId(session?.user.id ?? null);
    setUserEmail(session?.user.email ?? null);

    if (session) {
      await loadRecords(session.user.id);
    } else {
      setRecords([]);
      setLoaded(true);
    }
  }

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    if (!active) return;

    setUserId(session?.user.id ?? null);
    setUserEmail(session?.user.email ?? null);

    if (session) {
      setLoaded(false);

      // Defer the database request until after the auth callback.
      window.setTimeout(() => {
        if (active) {
          void loadRecords(session.user.id);
        }
      }, 0);
    } else {
      setRecords([]);
      setLoaded(true);
    }
  });

  void loadSession();

  return () => {
    active = false;
    subscription.unsubscribe();
  };
}, []);
  

  // Refresh the parking timer every 30 seconds.
  useEffect(() => {
    setCurrentTime(Date.now());

    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 30000);

    return () => clearInterval(timer);
  }, []);

  const activeParking = records.find(
    (record) => !record.completedAt
  );

  const parkingHistory = records.filter(
    (record) => record.completedAt
  );

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();
  setError("");

  if (!userId) {
    setError("Please log in before saving your parking location.");
    return;
  }

  if (!mallName.trim() || !floor.trim() || !zone.trim() || !bay.trim()) {
    setError("Please complete the mall, floor, zone and parking bay fields.");
    return;
  }

  if (activeParking) {
    setError("You already have an active parking session. Complete it before saving another one.");
    return;
  }

  const { data, error } = await supabase
    .from("parking_sessions")
    .insert({
      user_id: userId,
      mall_name: mallName.trim(),
      parking_floor: floor.trim(),
      parking_zone: zone.trim(),
      parking_bay: bay.trim(),
      notes: notes.trim(),
    })
    .select("*")
    .single();

  if (error) {
    setError(error.message);
    return;
  }

  setRecords((previous) => [
    convertParkingRow(data as ParkingRow),
    ...previous,
  ]);

  setMallName("");
  setFloor("");
  setZone("");
  setBay("");
  setNotes("");
}

  async function handleComplete(id: string) {
  const confirmed = window.confirm(
    "Have you collected your car and want to complete this parking session?"
  );

  if (!confirmed || !userId) return;

  const completedAt = new Date().toISOString();

  const { error } = await supabase
    .from("parking_sessions")
    .update({
      completed_at: completedAt,
    })
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    setError(error.message);
    return;
  }

  setRecords((previous) =>
    previous.map((record) =>
      record.id === id
        ? { ...record, completedAt }
        : record
    )
  );
}

  async function handleDelete(id: string) {
  const confirmed = window.confirm(
    "Are you sure you want to delete this parking record?"
  );

  if (!confirmed || !userId) return;

  const { error } = await supabase
    .from("parking_sessions")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    setError(error.message);
    return;
  }

  setRecords((previous) =>
    previous.filter((record) => record.id !== id)
  );
}

  function formatDate(date: string) {
    return new Date(date).toLocaleString("en-MY", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function getDuration(start: string, end?: string) {
    const startTime = new Date(start).getTime();
    const endTime = end
      ? new Date(end).getTime()
      : currentTime;

    const totalMinutes = Math.max(
      0,
      Math.floor((endTime - startTime) / 60000)
    );

    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours === 0) return `${minutes} min`;
    return `${hours} hr ${minutes} min`;
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      {/* Navigation */}
      <nav className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-xl text-white">
              P
            </span>

            <span className="text-xl font-bold tracking-tight">
              Park<span className="text-blue-600">Pal</span>
            </span>
          </Link>

          <div className="flex items-center gap-4">
            <span className="hidden text-sm font-medium text-slate-500 sm:block">
              Your personal parking assistant
            </span>

            {userEmail ? (
              <>
                <span className="hidden text-sm font-medium text-slate-700 sm:block">
                  {userEmail}
                </span>

                <button
                  onClick={handleLogout}
                  className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Logout
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Login
            </Link>
            )}
          </div>
        </div>
      </nav>

      <div className="mx-auto max-w-5xl px-5 py-10">
        {/* Welcome section */}
        <section className="mb-9">
          <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-blue-600">
            Welcome to ParkPal
          </p>

          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Never forget where you parked.
          </h1>

          <p className="mt-3 max-w-2xl leading-7 text-slate-600">
            Save your parking location and find your car easily when
            you are ready to leave.
          </p>
        </section>

        {/* Main content */}
        <div className="grid gap-8 lg:grid-cols-5">
          {/* Parking form */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3">
            <div className="mb-6">
              <h2 className="text-xl font-bold">
                Save Your Parking Location
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Enter the details of where you parked your car.
              </p>
            </div>

            <form onSubmit={handleSave} className="space-y-5">
              <div>
                <label htmlFor="mallName" className="mb-2 block text-sm font-semibold">
                  Shopping Mall <span className="text-red-500">*</span>
                </label>
                <input
                  id="mallName"
                  type="text"
                  placeholder="e.g. Pavilion Kuala Lumpur"
                  value={mallName}
                  onChange={(event) => setMallName(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="floor" className="mb-2 block text-sm font-semibold">
                    Parking Floor <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="floor"
                    type="text"
                    placeholder="e.g. P3"
                    value={floor}
                    onChange={(event) => setFloor(event.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label htmlFor="zone" className="mb-2 block text-sm font-semibold">
                    Parking Zone <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="zone"
                    type="text"
                    placeholder="e.g. Orange"
                    value={zone}
                    onChange={(event) => setZone(event.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="bay" className="mb-2 block text-sm font-semibold">
                  Parking Bay <span className="text-red-500">*</span>
                </label>
                <input
                  id="bay"
                  type="text"
                  placeholder="e.g. A-128"
                  value={bay}
                  onChange={(event) => setBay(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label htmlFor="notes" className="mb-2 block text-sm font-semibold">
                  Notes / Nearby Landmark
                </label>
                <textarea
                  id="notes"
                  rows={3}
                  placeholder="e.g. Near the lift, beside the red pillar..."
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  className="w-full resize-none rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {error && (
                <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={!loaded || !userId || !!activeParking}
                className="w-full rounded-xl bg-blue-600 px-5 py-3.5 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {!userId
                ? "Login to Save Parking"
                : activeParking
                  ? "Complete Current Parking First"
                  : "Save Parking Location"}
              </button>

              <p className="text-xs text-slate-400">
                * Required fields
              </p>
            </form>
          </section>

          {/* Current parking */}
          <section className="lg:col-span-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-xl font-bold">My Current Parking</h2>
                <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
                  {activeParking ? "Active" : "No active parking"}
                </span>
              </div>

              {activeParking ? (
                <div>
                  <div className="mb-5 rounded-xl bg-blue-50 p-4">
                    <p className="text-sm font-medium text-blue-700">
                      Currently parked at
                    </p>
                    <h3 className="mt-1 text-xl font-bold text-slate-900">
                      {activeParking.mallName}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">
                      Parked {formatDate(activeParking.parkedAt)}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-xs font-medium text-slate-500">
                        FLOOR
                      </p>
                      <p className="mt-1 text-lg font-bold">
                        {activeParking.floor}
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-4">
                      <p className="text-xs font-medium text-slate-500">
                        ZONE
                      </p>
                      <p className="mt-1 text-lg font-bold">
                        {activeParking.zone}
                      </p>
                    </div>

                    <div className="col-span-2 rounded-xl bg-slate-50 p-4">
                      <p className="text-xs font-medium text-slate-500">
                        PARKING BAY
                      </p>
                      <p className="mt-1 text-2xl font-bold text-blue-600">
                        {activeParking.bay}
                      </p>
                    </div>
                  </div>

                  {activeParking.notes && (
                    <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-4">
                      <p className="text-xs font-semibold text-slate-500">
                        ADDITIONAL NOTES
                      </p>
                      <p className="mt-1 text-sm text-slate-700">
                        {activeParking.notes}
                      </p>
                    </div>
                  )}

                  <div className="mt-5 rounded-xl bg-slate-900 p-4 text-white">
                    <p className="text-sm text-slate-300">
                      Parking duration
                    </p>
                    <p className="mt-1 text-3xl font-bold">
                      {getDuration(activeParking.parkedAt)}
                    </p>
                  </div>

                  <button
                    onClick={() => handleComplete(activeParking.id)}
                    className="mt-5 w-full rounded-xl border border-green-600 px-4 py-3 font-semibold text-green-700 transition hover:bg-green-50"
                  >
                    I have Collected My Car
                  </button>
                </div>
              ) : (
                <div className="py-10 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-3xl">
                    🚗
                  </div>
                  <h3 className="mt-4 font-semibold">
                    No parking location saved
                  </h3>
                  <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-500">
                    Fill in the parking form to save your current location.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-4 rounded-2xl bg-blue-600 p-5 text-white">
              <p className="text-sm font-medium text-blue-100">
                ParkPal Reminder
              </p>
              <p className="mt-2 text-lg font-bold">
                Remember your floor, zone and bay number.
              </p>
              <p className="mt-2 text-sm leading-6 text-blue-100">
                A little reminder now can save you a lot of time later.
              </p>
            </div>
          </section>
        </div>

        {/* Parking history */}
        <section className="mt-10">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold">Parking History</h2>
              <p className="mt-1 text-sm text-slate-500">
                Your previously saved parking locations.
              </p>
            </div>

            <span className="rounded-full bg-slate-200 px-3 py-1 text-sm font-semibold text-slate-700">
              {parkingHistory.length} records
            </span>
          </div>

          {parkingHistory.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="font-medium text-slate-600">
                No parking history yet.
              </p>
              <p className="mt-1 text-sm text-slate-400">
                Your completed parking sessions will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {parkingHistory.map((record) => (
                <div
                  key={record.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
                >
                  <div>
                    <h3 className="font-bold">{record.mallName}</h3>
                    <p className="mt-1 text-sm text-slate-600">
                      {record.floor} · {record.zone} · Bay {record.bay}
                    </p>
                    <p className="mt-2 text-xs text-slate-400">
                      {formatDate(record.parkedAt)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Duration: {getDuration(record.parkedAt, record.completedAt)}
                    </p>
                    {record.notes && (
                      <p className="mt-2 text-sm text-slate-500">
                        Notes: {record.notes}
                      </p>
                    )}
                  </div>

                  <button
                    onClick={() => handleDelete(record.id)}
                    className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="mt-12 border-t border-slate-200 py-6 text-center text-sm text-slate-400">
          © 2026 ParkPal. Your personal parking assistant.
        </footer>
      </div>
    </main>
  );
}
