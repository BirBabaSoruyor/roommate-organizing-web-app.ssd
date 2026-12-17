import { useEffect, useState } from "react";
import type { FormEvent } from "react";

const API_URL = "http://localhost:3001";

interface User {
  id: string;
  name: string;
  username: string;
  initials: string;
  avatarColor: string;
}

interface Roommate {
  id: string;
  name: string;
  initials: string;
  avatarColor: string;
  isYou: boolean;
}

interface Apartment {
  id: string;
  name: string;
  address: string;
  inviteCode: string;
  ownerId: string;
  roommates: Roommate[];
}

interface JoinRequest {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterUsername: string;
  createdAt: string;
}

interface MyPendingRequest {
  id: string;
  apartmentName: string;
}

interface Chore {
  id: string;
  title: string;
  icon: string;
  assigneeId: string;
  frequency: string;
  dueLabel: string;
  done: boolean;
}

interface Expense {
  id: string;
  title: string;
  category: string;
  amount: number;
  paidById: string;
  date: string;
  splits: { roommateId: string; amount: number; settled: boolean }[];
}

interface CalendarEvent {
  id: string;
  userId: string;
  title: string;
  description: string;
  startDate: string;
  startTime: string;
  endTime: string;
  recurrence: string;
}

async function api<T>(path: string, token: string | null, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.message || "Request failed");
  }
  return data as T;
}

export default function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("token"));
  const [user, setUser] = useState<User | null>(null);
  const [apartment, setApartment] = useState<Apartment | null>(null);
  const [myPendingReq, setMyPendingReq] = useState<MyPendingRequest | null>(null);
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [chores, setChores] = useState<Chore[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tab, setTab] = useState<"chores" | "expenses" | "calendar" | "roommates">("chores");
  const [error, setError] = useState<string>("");

  // Auth form state
  const [isSignup, setIsSignup] = useState(false);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  // Apartment setup state
  const [aptName, setAptName] = useState("");
  const [aptAddress, setAptAddress] = useState("");
  const [inviteCodeInput, setInviteCodeInput] = useState("");

  // Chore form state
  const [choreTitle, setChoreTitle] = useState("");
  const [choreAssignee, setChoreAssignee] = useState("");
  const [choreFreq, setChoreFreq] = useState<"daily" | "weekly" | "biweekly" | "monthly">("weekly");
  const [choreDue, setChoreDue] = useState("This week");

  // Expense form state
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expCategory, setExpCategory] = useState<"groceries" | "utilities" | "household" | "rent" | "other">("groceries");
  const [expPaidBy, setExpPaidBy] = useState("");

  // Calendar event form state
  const [evTitle, setEvTitle] = useState("");
  const [evDesc, setEvDesc] = useState("");
  const [evDate, setEvDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [evStart, setEvStart] = useState("10:00");
  const [evEnd, setEvEnd] = useState("11:00");

  const loadApartmentData = async (apt: Apartment, activeToken: string, currentUserId: string) => {
    const [c, e, ev] = await Promise.all([
      api<Chore[]>(`/apartments/${apt.id}/chores`, activeToken),
      api<Expense[]>(`/apartments/${apt.id}/expenses`, activeToken),
      api<CalendarEvent[]>(`/apartments/${apt.id}/calendar-events`, activeToken),
    ]);
    setChores(c);
    setExpenses(e);
    setEvents(ev);

    if (apt.ownerId === currentUserId) {
      const reqs = await api<JoinRequest[]>(`/apartments/${apt.id}/join-requests`, activeToken);
      setJoinRequests(reqs);
    } else {
      setJoinRequests([]);
    }
  };

  const refreshAll = async (activeToken: string) => {
    try {
      setError("");
      const me = await api<User>("/auth/me", activeToken);
      setUser(me);
      const apt = await api<Apartment | null>("/apartments/mine", activeToken);
      setApartment(apt);
      if (apt) {
        setMyPendingReq(null);
        setChoreAssignee((prev) => prev || me.id);
        setExpPaidBy((prev) => prev || me.id);
        await loadApartmentData(apt, activeToken, me.id);
      } else {
        const pending = await api<MyPendingRequest | null>("/join-requests/mine", activeToken);
        setMyPendingReq(pending);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data");
    }
  };

  useEffect(() => {
    if (token) {
      refreshAll(token);
    }
  }, [token]);

  const handleAuth = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const endpoint = isSignup ? "/auth/signup" : "/auth/login";
      const body = isSignup ? { name, username, password } : { username, password };
      const data = await api<{ token: string; user: User }>(endpoint, null, {
        method: "POST",
        body: JSON.stringify(body),
      });
      localStorage.setItem("token", data.token);
      setToken(data.token);
      setUser(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
    setApartment(null);
    setChores([]);
    setExpenses([]);
    setEvents([]);
  };

  const handleCreateApartment = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError("");
    try {
      await api<Apartment>("/apartments", token, {
        method: "POST",
        body: JSON.stringify({ name: aptName, address: aptAddress }),
      });
      setAptName("");
      setAptAddress("");
      await refreshAll(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create apartment");
    }
  };

  const handleJoinByCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError("");
    try {
      await api("/join-requests", token, {
        method: "POST",
        body: JSON.stringify({ code: inviteCodeInput }),
      });
      setInviteCodeInput("");
      await refreshAll(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send join request");
    }
  };

  const handleRespondJoin = async (reqId: string, accept: boolean) => {
    if (!token) return;
    setError("");
    try {
      await api(`/join-requests/${reqId}/respond`, token, {
        method: "POST",
        body: JSON.stringify({ accept }),
      });
      await refreshAll(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  };

  const handleAddChore = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !apartment) return;
    setError("");
    try {
      await api("/chores", token, {
        method: "POST",
        body: JSON.stringify({
          apartmentId: apartment.id,
          title: choreTitle,
          assigneeId: choreAssignee || user?.id,
          frequency: choreFreq,
          icon: "broom",
          dueLabel: choreDue || "Soon",
        }),
      });
      setChoreTitle("");
      await refreshAll(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add chore");
    }
  };

  const handleToggleChore = async (chore: Chore) => {
    if (!token) return;
    try {
      await api(`/chores/${chore.id}/done`, token, {
        method: "PATCH",
        body: JSON.stringify({ done: !chore.done }),
      });
      await refreshAll(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update chore");
    }
  };

  const handleDeleteChore = async (id: string) => {
    if (!token) return;
    try {
      await api(`/chores/${id}`, token, { method: "DELETE" });
      await refreshAll(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete chore");
    }
  };

  const handleAddExpense = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !apartment) return;
    setError("");
    const amount = parseFloat(expAmount);
    if (isNaN(amount) || amount <= 0) {
      setError("Enter a valid positive amount.");
      return;
    }
    const perPerson = Math.round((amount / apartment.roommates.length) * 100) / 100;
    const paidById = expPaidBy || user!.id;
    const splits = apartment.roommates.map((rm) => ({
      roommateId: rm.id,
      amount: perPerson,
      settled: rm.id === paidById,
    }));

    try {
      await api("/expenses", token, {
        method: "POST",
        body: JSON.stringify({
          apartmentId: apartment.id,
          title: expTitle,
          category: expCategory,
          amount,
          paidById,
          splits,
        }),
      });
      setExpTitle("");
      setExpAmount("");
      await refreshAll(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add expense");
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (!token) return;
    try {
      await api(`/expenses/${id}`, token, { method: "DELETE" });
      await refreshAll(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete expense");
    }
  };

  const handleAddEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !apartment) return;
    setError("");
    try {
      await api("/calendar-events", token, {
        method: "POST",
        body: JSON.stringify({
          apartmentId: apartment.id,
          title: evTitle,
          description: evDesc,
          startDate: evDate,
          startTime: evStart,
          endTime: evEnd,
          recurrence: "none",
        }),
      });
      setEvTitle("");
      setEvDesc("");
      await refreshAll(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add event");
    }
  };

  const handleDeleteEvent = async (id: string) => {
    if (!token) return;
    try {
      await api(`/calendar-events/${id}`, token, { method: "DELETE" });
      await refreshAll(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete event");
    }
  };

  const roommateName = (id: string) =>
    apartment?.roommates.find((r) => r.id === id)?.name || "Unknown";

  // 1. LOGIN / SIGNUP SCREEN
  if (!token || !user) {
    return (
      <div className="auth-box">
        <h2 style={{ marginBottom: 6 }}>Roommate Organizer</h2>
        <p className="muted" style={{ marginBottom: 18 }}>
          {isSignup ? "Create an account to get started" : "Sign in to your account"}
        </p>
        {error && <div className="error-banner">{error}</div>}
        <form onSubmit={handleAuth} className="list">
          {isSignup && (
            <input
              placeholder="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          )}
          <input
            placeholder="Username (3-20 chars)"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button type="submit">{isSignup ? "Sign Up" : "Log In"}</button>
        </form>
        <p style={{ marginTop: 14, textAlign: "center" }} className="muted">
          {isSignup ? "Already have an account?" : "No account yet?"}{" "}
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setError("");
              setIsSignup(!isSignup);
            }}
          >
            {isSignup ? "Log in" : "Sign up"}
          </a>
        </p>
      </div>
    );
  }

  // 2. NO APARTMENT YET SCREEN
  if (!apartment) {
    return (
      <div className="container">
        <div className="header">
          <div>
            <h2>Welcome, {user.name}</h2>
            <span className="muted" style={{ color: "#cbd5e1" }}>@{user.username}</span>
          </div>
          <button className="secondary" onClick={handleLogout}>Log Out</button>
        </div>

        {error && <div className="error-banner">{error}</div>}

        {myPendingReq && (
          <div className="card">
            <h3>Pending Join Request</h3>
            <p className="muted">
              Waiting for the owner of <strong>{myPendingReq.apartmentName}</strong> to accept your request.
            </p>
          </div>
        )}

        <div className="card">
          <h3>Create a New Apartment</h3>
          <form onSubmit={handleCreateApartment} className="form-grid">
            <input
              placeholder="Apartment Name (e.g. Dorm 4B)"
              value={aptName}
              onChange={(e) => setAptName(e.target.value)}
              required
            />
            <input
              placeholder="Address"
              value={aptAddress}
              onChange={(e) => setAptAddress(e.target.value)}
              required
            />
            <button type="submit">Create Apartment</button>
          </form>
        </div>

        <div className="card">
          <h3>Join an Existing Apartment</h3>
          <form onSubmit={handleJoinByCode} className="form-grid">
            <input
              placeholder="Enter Invite Code"
              value={inviteCodeInput}
              onChange={(e) => setInviteCodeInput(e.target.value)}
              required
            />
            <button type="submit">Send Join Request</button>
          </form>
        </div>
      </div>
    );
  }

  // 3. MAIN DASHBOARD
const balancesByRoommate = apartment.roommates
    .filter((rm) => rm.id !== user.id)
    .map((rm) => {
      const balance = expenses.reduce((acc, ex) => {
        if (ex.paidById === user.id) {
          const theyOweMe = ex.splits
            .filter((s) => s.roommateId === rm.id && !s.settled)
            .reduce((sum, s) => sum + s.amount, 0);
          return acc + theyOweMe;
        }
        if (ex.paidById === rm.id) {
          const iOweThem = ex.splits
            .filter((s) => s.roommateId === user.id && !s.settled)
            .reduce((sum, s) => sum + s.amount, 0);
          return acc - iOweThem;
        }
        return acc;
      }, 0);
      return { roommate: rm, balance };
    });
  return (
    <div className="container">
      <div className="header">
        <div>
          <h2>{apartment.name}</h2>
          <div className="muted" style={{ color: "#cbd5e1" }}>{apartment.address}</div>
          <span className="badge">Invite Code: {apartment.inviteCode}</span>
        </div>
        <div className="row">
          <span>{user.name}</span>
          <button className="secondary" onClick={handleLogout}>Log Out</button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="tabs">
        <button className={`tab-btn ${tab === "chores" ? "active" : ""}`} onClick={() => setTab("chores")}>
          Chores ({chores.length})
        </button>
        <button className={`tab-btn ${tab === "expenses" ? "active" : ""}`} onClick={() => setTab("expenses")}>
Expenses ({expenses.length})
        </button>
        <button className={`tab-btn ${tab === "calendar" ? "active" : ""}`} onClick={() => setTab("calendar")}>
          Calendar ({events.length})
        </button>
        <button className={`tab-btn ${tab === "roommates" ? "active" : ""}`} onClick={() => setTab("roommates")}>
          Roommates ({apartment.roommates.length})
        </button>
      </div>

      {tab === "chores" && (
        <div className="card">
          <h3>Add Chore</h3>
          <form onSubmit={handleAddChore} className="form-grid">
            <input
              placeholder="Chore title (e.g. Take out trash)"
              value={choreTitle}
              onChange={(e) => setChoreTitle(e.target.value)}
              required
            />
            <select value={choreAssignee} onChange={(e) => setChoreAssignee(e.target.value)}>
              {apartment.roommates.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
            <select
              value={choreFreq}
              onChange={(e) => setChoreFreq(e.target.value as "daily" | "weekly" | "biweekly" | "monthly")}
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="biweekly">Biweekly</option>
              <option value="monthly">Monthly</option>
            </select>
            <input
              placeholder="Due label (e.g. Friday)"
              value={choreDue}
              onChange={(e) => setChoreDue(e.target.value)}
            />
            <button type="submit">Add Chore</button>
          </form>

          <div className="list">
            {chores.length === 0 && <p className="muted">No chores yet.</p>}
            {chores.map((c) => (
              <div key={c.id} className={`list-item ${c.done ? "done" : ""}`}>
                <div className="row">
                  <input
                    type="checkbox"
                    style={{ width: "auto" }}
                    checked={c.done}
                    onChange={() => handleToggleChore(c)}
                  />
                  <div>
                    <strong>{c.title}</strong>
                    <div className="muted">
                      Assigned to {roommateName(c.assigneeId)} • {c.frequency} • Due: {c.dueLabel}
                    </div>
                  </div>
                </div>
                <button className="danger" onClick={() => handleDeleteChore(c.id)}>Delete</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "expenses" && (
        <div className="card">
	<div style={{ marginBottom: 20 }}>
            <h3>Balances</h3>
            <div className="list">
              {balancesByRoommate.length === 0 && (
                <p className="muted">No other roommates yet.</p>
              )}
              {balancesByRoommate.map(({ roommate, balance }) => (
                <div key={roommate.id} className="list-item">
                  <div>
                    {balance > 0 ? (
                      <>
                        <strong>{roommate.name}</strong> owes you{" "}
                        <strong style={{ color: "#10b981" }}>${balance.toFixed(2)}</strong>
                      </>
                    ) : balance < 0 ? (
                      <>
                        You owe <strong>{roommate.name}</strong>{" "}
                        <strong style={{ color: "#ef4444" }}>${Math.abs(balance).toFixed(2)}</strong>
                      </>
                    ) : (
                      <span className="muted">
                        Settled with <strong>{roommate.name}</strong>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <h3>Add Shared Expense</h3>
          <form onSubmit={handleAddExpense} className="form-grid">
            <input
              placeholder="Description (e.g. Internet bill)"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              required
            />
            <input
              type="number"
              step="0.01"
              placeholder="Amount ($)"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              required
            />
            <select
              value={expCategory}
              onChange={(e) =>
                setExpCategory(e.target.value as "groceries" | "utilities" | "household" | "rent" | "other")
              }
            >
              <option value="groceries">Groceries</option>
              <option value="utilities">Utilities</option>
              <option value="household">Household</option>
              <option value="rent">Rent</option>
              <option value="other">Other</option>
            </select>
            <select value={expPaidBy} onChange={(e) => setExpPaidBy(e.target.value)}>
              {apartment.roommates.map((r) => (
                <option key={r.id} value={r.id}>Paid by: {r.name}</option>
              ))}
            </select>
            <button type="submit">Add Expense</button>
          </form>

          <div className="list">
            {expenses.length === 0 && <p className="muted">No expenses logged yet.</p>}
            {expenses.map((ex) => (
              <div key={ex.id} className="list-item">
                <div>
                  <strong>{ex.title}</strong> — ${ex.amount.toFixed(2)} ({ex.category})
                  <div className="muted">
                    Paid by {roommateName(ex.paidById)} on {ex.date} • Split equally ($
                    {(ex.amount / Math.max(ex.splits.length, 1)).toFixed(2)} / person)
                  </div>
                </div>
                <button className="danger" onClick={() => handleDeleteExpense(ex.id)}>Delete</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "calendar" && (
        <div className="card">
          <h3>Add Shared Event</h3>
          <form onSubmit={handleAddEvent} className="form-grid">
            <input
              placeholder="Event Title"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              required
            />
            <input
              placeholder="Description"
              value={evDesc}
              onChange={(e) => setEvDesc(e.target.value)}
            />
            <input type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} required />
            <input type="time" value={evStart} onChange={(e) => setEvStart(e.target.value)} required />
            <input type="time" value={evEnd} onChange={(e) => setEvEnd(e.target.value)} required />
            <button type="submit">Add Event</button>
          </form>

          <div className="list">
            {events.length === 0 && <p className="muted">No events scheduled.</p>}
            {events.map((ev) => (
              <div key={ev.id} className="list-item">
                <div>
                  <strong>{ev.title}</strong> ({ev.startDate} • {ev.startTime}–{ev.endTime})
                  <div className="muted">
                    By {roommateName(ev.userId)} {ev.description ? `• ${ev.description}` : ""}
                  </div>
                </div>
                {ev.userId === user.id && (
                  <button className="danger" onClick={() => handleDeleteEvent(ev.id)}>Delete</button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "roommates" && (
        <div className="card">
          <h3>Roommates</h3>
          <div className="list">
            {apartment.roommates.map((r) => (
              <div key={r.id} className="list-item">
                <div>
                  <strong>{r.name}</strong> {r.isYou && "(You)"}
                  {r.id === apartment.ownerId && <span className="muted"> • Owner</span>}
                </div>
              </div>
            ))}
          </div>

          {joinRequests.length > 0 && (
            <div style={{ marginTop: 24 }}>
              <h3>Pending Join Requests</h3>
              <div className="list">
                {joinRequests.map((req) => (
                  <div key={req.id} className="list-item">
                    <div>
                      <strong>{req.requesterName}</strong> (@{req.requesterUsername})
                    </div>
                    <div className="row">
                      <button className="success" onClick={() => handleRespondJoin(req.id, true)}>
                        Accept
                      </button>
                      <button className="danger" onClick={() => handleRespondJoin(req.id, false)}>
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}