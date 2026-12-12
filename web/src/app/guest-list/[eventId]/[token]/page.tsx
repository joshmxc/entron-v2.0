"use client";

import { use, useState } from "react";
import useSWR from "swr";
import { Search, Phone, CheckCircle2 } from "lucide-react";
import { BrandMark } from "@/components/BrandLogo";

interface Guest {
  fullName: string;
  phone: string;
  smsReceived: boolean;
  whatsappReceived: boolean;
}

export default function PublicGuestListPage({
  params,
}: {
  params: Promise<{ eventId: string; token: string }>;
}) {
  const { eventId, token } = use(params);
  const [search, setSearch] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [savingGuest, setSavingGuest] = useState(false);
  const [addError, setAddError] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [guestType, setGuestType] = useState("SINGLE");
  const query = search ? `?search=${encodeURIComponent(search)}` : "";
  const fetcher = (url: string) => fetch(url).then((response) => {
    if (!response.ok) throw new Error("Guest list not available");
    return response.json();
  });
  const { data, error, isLoading } = useSWR(
    `/api/v1/public/guest-list/${eventId}/${token}${query}`,
    fetcher
  );
  const guests: Guest[] = data?.data?.guests ?? [];
  const eventName = data?.data?.eventName ?? "Guest List";

  const addGuest = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingGuest(true);
    setAddError("");
    try {
      const response = await fetch(`/api/v1/public/guest-list/${eventId}/${token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
          guestType,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not add guest");
      setFirstName("");
      setLastName("");
      setPhone("");
      setGuestType("SINGLE");
      setShowAddForm(false);
      window.location.reload();
    } catch (caught) {
      setAddError(caught instanceof Error ? caught.message : "Could not add guest");
    } finally {
      setSavingGuest(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100">
      <div className="mx-auto max-w-3xl">
        <div className="mb-7 text-center">
          <BrandMark size={56} className="mx-auto mb-4 rounded-2xl shadow-lg shadow-blue-600/20" />
          <h1 className="text-2xl font-bold">{eventName}</h1>
          <p className="mt-1 text-sm text-slate-400">Guest name, phone and card delivery status</p>
        </div>

        <div className="relative mb-4">
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search guest name or phone..."
            className="w-full rounded-xl border border-slate-700 bg-slate-900 py-3 pl-12 pr-4 text-slate-100 outline-none focus:border-blue-500"
          />
        </div>

        <div className="mb-4 flex justify-end">
          <button
            type="button"
            onClick={() => setShowAddForm((current) => !current)}
            className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            {showAddForm ? "Close" : "Add guest"}
          </button>
        </div>

        {showAddForm && (
          <form onSubmit={addGuest} className="mb-4 grid gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-2">
            {addError && <p className="sm:col-span-2 text-sm text-red-400">{addError}</p>}
            <input value={firstName} onChange={(event) => setFirstName(event.target.value)} required placeholder="First name" />
            <input value={lastName} onChange={(event) => setLastName(event.target.value)} placeholder="Last name" />
            <input value={phone} onChange={(event) => setPhone(event.target.value)} required placeholder="Phone number" />
            <select value={guestType} onChange={(event) => setGuestType(event.target.value)}>
              <option value="SINGLE">Single</option>
              <option value="DOUBLE">Double</option>
              <option value="FAMILY">Family</option>
              <option value="VIP">VIP</option>
            </select>
            <button type="submit" disabled={savingGuest} className="sm:col-span-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
              {savingGuest ? "Adding..." : "Add guest and generate card"}
            </button>
          </form>
        )}

        {isLoading && <p className="py-10 text-center text-slate-500">Loading guest list...</p>}
        {error && <p className="py-10 text-center text-red-400">Guest list is not available.</p>}

        {!isLoading && !error && (
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
            {guests.length === 0 ? (
              <p className="py-10 text-center text-slate-500">No matching guests found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] table-fixed text-left">
                  <thead className="border-b border-slate-800 bg-slate-950/60">
                    <tr>
                      <th className="w-[34%] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Name</th>
                      <th className="w-[28%] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Phone</th>
                      <th className="w-[19%] px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-slate-400">SMS</th>
                      <th className="w-[19%] px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-slate-400">WhatsApp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {guests.map((guest, index) => (
                      <tr
                        key={`${guest.fullName}-${guest.phone}-${index}`}
                        className="border-b border-slate-800 last:border-b-0"
                      >
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600/15 text-sm font-bold text-blue-400">
                              {guest.fullName.charAt(0).toUpperCase()}
                            </div>
                            <p className="truncate font-medium text-slate-100">{guest.fullName || "—"}</p>
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          {guest.phone ? (
                            <p className="flex items-center gap-1 text-sm text-slate-300">
                              <Phone className="h-3.5 w-3.5 text-slate-500" />
                              {guest.phone}
                            </p>
                          ) : (
                            <span className="text-sm text-slate-500">—</span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-center">
                          {guest.smsReceived ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-green-700/40 bg-green-950/40 px-2 py-1 text-xs font-semibold text-green-400">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Received
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500">Not sent</span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-center">
                          {guest.whatsappReceived ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-green-700/40 bg-green-950/40 px-2 py-1 text-xs font-semibold text-green-400">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Received
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500">Not sent</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
