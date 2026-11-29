import { useEffect, useState } from "react";
import {
    BrowserRouter,
    Routes,
    Route,
    Link,
    useNavigate,
    useParams,
} from "react-router-dom";
import AuthPage from "./AuthPage";
import {
    apiFetch,
    logout,
    verifyPersonBlockchain,
    searchLinkedInOsint,
    searchSavedPersons
} from "./api";
import "./App.css";

const API = "http://localhost:8080/api";

// ── Get user role from localStorage ──
function getUserRole() {
    return localStorage.getItem("role") || "USER";
}

// ── Smart avatar: only admins see photos, users see lock ──
function getAvatarUrl(photoUrl, fullName) {
    const role = getUserRole();
    const fallback = `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName || "?")}&background=1a73e8&color=fff&size=128&bold=true&rounded=true`;

    // Non-admin users don't get to see photos
    if (role !== "ADMIN") {
        return null;
    }

    if (!photoUrl || !photoUrl.startsWith("http")) return fallback;
    if (photoUrl.includes("example.com") || photoUrl.includes("placeholder")) return fallback;
    return photoUrl;
}

// ── Photo Box Component (Handles role-based visibility) ──
function PhotoBox({ photoUrl, fullName, size = "large" }) {
    const role = getUserRole();
    const isAdmin = role === "ADMIN";

    const sizeStyles = size === "small"
        ? { width: "48px", height: "48px" }
        : { width: "100%", height: "100%", minHeight: "120px" };

    if (!isAdmin) {
        return (
            <div style={{
                ...sizeStyles,
                background: "linear-gradient(135deg, #1a1a2e, #16213e)",
                borderRadius: "12px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                border: "1px solid #333"
            }}>
                <span style={{ fontSize: size === "small" ? "20px" : "32px" }}>🔒</span>
                <span style={{
                    fontSize: size === "small" ? "8px" : "10px",
                    color: "#888",
                    textAlign: "center",
                    padding: "0 4px"
                }}>
                    Upgrade to see
                </span>
            </div>
        );
    }

    const avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName || "?")}&background=1a73e8&color=fff&size=128&bold=true&rounded=true`;
    const imgSrc = (photoUrl && photoUrl.startsWith("http")) ? photoUrl : avatarUrl;

    return (
        <img
            src={imgSrc}
            alt={fullName}
            style={{
                ...sizeStyles,
                objectFit: "cover",
                borderRadius: "12px",
                border: "1px solid #1a73e8"
            }}
            onError={(e) => {
                e.target.src = avatarUrl;
            }}
        />
    );
}

// ── Shared helper: call /api/ai/enrich and return filled profile fields ──
async function enrichPersonByName(name) {
    const res = await fetch(`${API}/ai/enrich`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({ name }),
    });

    if (!res.ok) throw new Error(`Enrich failed: ${res.status}`);
    return res.json();
}

// ── Search online and auto-save results to case ──
function SearchAndSaveSection({ caseId, onSaved }) {
    const [searchName, setSearchName] = useState("");
    const [saving, setSaving] = useState(false);
    const [savedResults, setSavedResults] = useState([]);
    const [saveError, setSaveError] = useState(null);

    async function handleSearchAndSave() {
        if (!searchName.trim()) {
            alert("Enter a person name to search");
            return;
        }
        setSaving(true);
        setSavedResults([]);
        setSaveError(null);
        try {
            const res = await fetch(
                `${API}/osint/search-and-save?name=${encodeURIComponent(searchName.trim())}&caseId=${caseId}`,
                {
                    method: "POST",
                    headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
                }
            );
            if (!res.ok) throw new Error(`Failed: ${res.status}`);
            const data = await res.json();
            setSavedResults(Array.isArray(data) ? data : []);
            onSaved(); // refresh people list
        } catch (err) {
            console.error(err);
            setSaveError("Search failed. Make sure the backend is running.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <>
            <div className="query-row">
                <input
                    placeholder="Enter full name (e.g. Jonas Jonaitis...)"
                    value={searchName}
                    onChange={(e) => setSearchName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSearchAndSave()}
                />
                <button onClick={handleSearchAndSave} disabled={saving}>
                    {saving ? "Searching & Saving..." : "🔍 Search & Save to Case"}
                </button>
            </div>

            {saving && (
                <p className="empty-text" style={{ marginTop: "1rem" }}>
                    Searching LinkedIn profiles and saving to case... please wait.
                </p>
            )}

            {saveError && (
                <p className="warn-text" style={{ marginTop: "0.75rem" }}>{saveError}</p>
            )}

            {savedResults.length > 0 && !saving && (
                <div className="query-results" style={{ marginTop: "1rem" }}>
                    <p className="good-text" style={{ marginBottom: "0.5rem" }}>
                        ✓ {savedResults.length} person(s) found and saved to this case.
                    </p>
                    {savedResults.map((p, i) => (
                        <div className="query-box" key={i}>
                            <div>
                                <strong>{p.fullName}</strong>
                                <p>{[p.jobTitle, p.company, p.location].filter(Boolean).join(" · ")}</p>
                                {p.sourceUrl && <small>{p.sourceUrl}</small>}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {savedResults.length === 0 && !saving && saveError === null && searchName && (
                <></>
            )}
        </>
    );
}

// ── Consolidated AI analysis for entire case ──
function CaseAnalysisSection({ caseId }) {
    const [report, setReport] = useState(null);
    const [analyzing, setAnalyzing] = useState(false);
    const [analyzeError, setAnalyzeError] = useState(null);

    async function analyzeCase() {
        setAnalyzing(true);
        setReport(null);
        setAnalyzeError(null);
        try {
            const data = await apiFetch(`/ai/analyze/case/${caseId}`, { method: "POST" });
            setReport(data);
        } catch (err) {
            console.error(err);
            setAnalyzeError("Analysis failed. Please try again.");
        } finally {
            setAnalyzing(false);
        }
    }

    return (
        <>
            <div className="query-row">
                <button onClick={analyzeCase} disabled={analyzing} className="wide-blue-btn">
                    {analyzing ? "Analyzing..." : report ? "⚙ Re-Analyze Case" : "⚙ Analyze All People in Case"}
                </button>
            </div>

            {analyzing && (
                <p className="empty-text" style={{ marginTop: "1rem" }}>
                    AI is analyzing all profiles in this case... please wait.
                </p>
            )}

            {analyzeError && (
                <p className="warn-text" style={{ marginTop: "0.75rem" }}>{analyzeError}</p>
            )}

            {report && !analyzing && (
                <div style={{ marginTop: "1.5rem" }}>
                    <div className="detail-description">
                        <h3>📋 Consolidated Summary</h3>
                        <p style={{ lineHeight: "1.7", fontSize: "14px" }}>
                            {report.consolidatedSummary}
                        </p>
                    </div>

                    <div className="blockchain-grid" style={{ marginTop: "1rem" }}>
                        <div className="blockchain-box">
                            <h3>👥 Profiles Analyzed</h3>
                            <p style={{ fontSize: "28px", fontWeight: "bold" }} className="good-text">
                                {report.profileCount}
                            </p>
                        </div>
                        <div className="blockchain-box" style={{ gridColumn: "span 2" }}>
                            <h3>🔍 Confidence Assessment</h3>
                            <p style={{ fontSize: "13px", lineHeight: "1.6" }}>
                                {report.confidenceAssessment}
                            </p>
                        </div>
                    </div>

                    {report.profileNames?.length > 0 && (
                        <div className="detail-description" style={{ marginTop: "1rem" }}>
                            <h3>👤 People Included</h3>
                            <div className="action-row" style={{ flexWrap: "wrap", gap: "8px", marginTop: "8px" }}>
                                {report.profileNames.map((name, i) => (
                                    <span key={i} className="status-pill IN_PROGRESS">{name}</span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </>
    );
}

function TopUserBar({ onLogout }) {
    const role = getUserRole();
    return (
        <div className="top-user-bar">
            <Link className="admin-link" to="/admin/audit-logs">
                Security Logs
            </Link>

            <Link className="admin-link" to="/">
                Dashboard
            </Link>

            <span>
                Logged in as {localStorage.getItem("username")} (
                {role})
            </span>

            <button
                className="logout-btn"
                onClick={() => {
                    logout();
                    onLogout();
                }}
            >
                Logout
            </button>
        </div>
    );
}

function Dashboard() {
    const [cases, setCases] = useState([]);
    const [editingId, setEditingId] = useState(null);
    const [query, setQuery] = useState("");
    const [queryType, setQueryType] = useState("General");
    const [queries, setQueries] = useState([]);
    const [linkedInResults, setLinkedInResults] = useState([]);
    const [linkedInLoading, setLinkedInLoading] = useState(false);
    const [savedPersons, setSavedPersons] = useState([]);

    // AI person search on dashboard
    const [enrichSearch, setEnrichSearch] = useState("");
    const [enriching, setEnriching] = useState(false);
    const [enrichResult, setEnrichResult] = useState(null);
    const [enrichError, setEnrichError] = useState(null);

    const [form, setForm] = useState({
        title: "",
        description: "",
        status: "OPEN",
    });

    useEffect(() => {
        loadCases();
    }, []);

    async function loadCases() {
        try {
            const data = await apiFetch("/cases");
            setCases(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error(err);
            setCases([]);
        }
    }

    async function saveCase() {
        if (!form.title.trim()) {
            alert("Case title is required");
            return;
        }

        const path = editingId ? `/cases/${editingId}` : "/cases";
        const method = editingId ? "PUT" : "POST";

        await apiFetch(path, {
            method,
            body: JSON.stringify(form),
        });

        setForm({ title: "", description: "", status: "OPEN" });
        setEditingId(null);
        loadCases();
    }

    function editCase(c) {
        setEditingId(c.id);
        setForm({
            title: c.title || "",
            description: c.description || "",
            status: c.status || "OPEN",
        });
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    async function deleteCase(id) {
        if (!window.confirm("Delete this case?")) return;
        await apiFetch(`/cases/${id}`, { method: "DELETE" });
        loadCases();
    }

    function normalizeLithuanian(text) {
        return text
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/ą/g, "a").replace(/č/g, "c").replace(/ę/g, "e")
            .replace(/ė/g, "e").replace(/į/g, "i").replace(/š/g, "s")
            .replace(/ų/g, "u").replace(/ū/g, "u").replace(/ž/g, "z")
            .replace(/Ą/g, "A").replace(/Č/g, "C").replace(/Ę/g, "E")
            .replace(/Ė/g, "E").replace(/Į/g, "I").replace(/Š/g, "S")
            .replace(/Ų/g, "U").replace(/Ū/g, "U").replace(/Ž/g, "Z");
    }

    async function generateQueries() {
        if (!query.trim()) {
            alert("Enter keyword, name, username, company, etc.");
            return;
        }

        const originalText = query.trim();
        const text = normalizeLithuanian(originalText);
        const exact = `"${text}"`;

        const list = [
            {
                title: "Google Exact Match",
                query: exact,
                url: `https://www.google.com/search?q=${encodeURIComponent(exact)}`,
            },
            {
                title: "LinkedIn Profile Search",
                query: `site:linkedin.com/in ${exact}`,
                url: `https://www.google.com/search?q=${encodeURIComponent(`site:linkedin.com/in ${exact}`)}`,
            },
            {
                title: "GitHub Search",
                query: `site:github.com ${exact}`,
                url: `https://www.google.com/search?q=${encodeURIComponent(`site:github.com ${exact}`)}`,
            },
            {
                title: "PDF Documents",
                query: `${exact} filetype:pdf`,
                url: `https://www.google.com/search?q=${encodeURIComponent(`${exact} filetype:pdf`)}`,
            },
            {
                title: "DuckDuckGo",
                query: text,
                url: `https://duckduckgo.com/?q=${encodeURIComponent(text)}`,
            },
        ];

        setQueries(list);

        try {
            const normalizedText = normalizeText(text);
            const persons = await searchSavedPersons(normalizedText);
            setSavedPersons(Array.isArray(persons) ? persons : []);
        } catch (err) {
            console.error(err);
            setSavedPersons([]);
        }

        try {
            setLinkedInLoading(true);
            const timeout = new Promise((_, reject) =>
                setTimeout(() => reject(new Error("LinkedIn search timed out")), 12000)
            );
            const results = await Promise.race([searchLinkedInOsint(text), timeout]);
            setLinkedInResults(Array.isArray(results) ? results : []);
        } catch (err) {
            console.error(err);
            setLinkedInResults([]);
        } finally {
            setLinkedInLoading(false);
        }
    }

    async function copyQuery(text) {
        await navigator.clipboard.writeText(text);
        alert("Copied");
    }

    async function handleDashboardEnrich() {
        if (!enrichSearch.trim()) {
            alert("Enter a person name to search");
            return;
        }
        setEnriching(true);
        setEnrichResult(null);
        setEnrichError(null);
        try {
            const result = await enrichPersonByName(enrichSearch.trim());
            setEnrichResult(result);
        } catch (err) {
            console.error(err);
            setEnrichError("Search failed. Make sure the backend is running.");
        } finally {
            setEnriching(false);
        }
    }

    return (
        <div className="page">
            <header className="main-header">
                <h1>OSINT Investigation Dashboard</h1>
                <p>Spring Boot + React + MySQL</p>
            </header>

            <section className="card">
                <h2>{editingId ? "Edit Case" : "Create New Case"}</h2>
                <div className="case-form-row">
                    <input
                        placeholder="Case title"
                        value={form.title}
                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                    />
                    <input
                        placeholder="Case description"
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                    />
                    <select
                        value={form.status}
                        onChange={(e) => setForm({ ...form, status: e.target.value })}
                    >
                        <option value="OPEN">OPEN</option>
                        <option value="IN_PROGRESS">IN_PROGRESS</option>
                        <option value="CLOSED">CLOSED</option>
                    </select>
                    <button onClick={saveCase}>
                        {editingId ? "Update Case" : "Create Case"}
                    </button>
                </div>
            </section>

            {/* ── AI Person Search on Dashboard ── */}
            <section className="card">
                <h2>🔍 AI Person Search</h2>
                <p className="empty-text" style={{ marginBottom: "1rem" }}>
                    Search any person by name — AI will find their public profile info from LinkedIn, GitHub, Google and other sources.
                </p>

                <div className="query-row">
                    <input
                        placeholder="Enter full name (e.g. Jonas Jonaitis, Elon Musk...)"
                        value={enrichSearch}
                        onChange={(e) => setEnrichSearch(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleDashboardEnrich()}
                    />
                    <button onClick={handleDashboardEnrich} disabled={enriching}>
                        {enriching ? "Searching..." : "Search Person"}
                    </button>
                </div>

                {enriching && (
                    <p className="empty-text" style={{ marginTop: "1rem" }}>
                        Searching public sources... this may take a few seconds.
                    </p>
                )}

                {enrichError && (
                    <p className="warn-text" style={{ marginTop: "1rem" }}>{enrichError}</p>
                )}

                {enrichResult && !enriching && (
                    <div className="query-results" style={{ marginTop: "1rem" }}>
                        <div className="query-box" style={{ flexDirection: "column", alignItems: "flex-start", gap: "10px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "14px", width: "100%" }}>
                                <PhotoBox
                                    photoUrl={enrichResult.profilePhotoUrl}
                                    fullName={enrichResult.fullName || enrichSearch}
                                    size="small"
                                />
                                <div style={{ flex: 1 }}>
                                    <strong style={{ fontSize: "16px" }}>{enrichResult.fullName || enrichSearch}</strong>
                                    <p style={{ margin: "3px 0 0" }}>
                                        {[enrichResult.jobTitle, enrichResult.company, enrichResult.location].filter(Boolean).join(" · ")}
                                    </p>
                                    <p style={{ marginTop: "6px", fontSize: "12px", opacity: 0.6 }}>
                                        Confidence: {Math.round((enrichResult.confidenceScore || 0) * 100)}% · Source: {enrichResult.sourceType}
                                    </p>
                                </div>
                            </div>
                            {enrichResult.collectedText && (
                                <p style={{ marginTop: "8px", fontSize: "13px", opacity: 0.8 }}>
                                    {enrichResult.collectedText.substring(0, 250)}
                                    {enrichResult.collectedText.length > 250 ? "…" : ""}
                                </p>
                            )}
                            <p className="empty-text" style={{ fontSize: "13px" }}>
                                💡 Open a case and use <strong>Search &amp; Auto-Fill</strong> to add this person to an investigation with all fields filled automatically.
                            </p>
                        </div>
                    </div>
                )}
            </section>

            <section className="card">
                <h2>OSINT Query Builder</h2>
                <div className="query-row">
                    <input
                        placeholder="Enter keyword, name, username, company, etc."
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                    <select value={queryType} onChange={(e) => setQueryType(e.target.value)}>
                        <option>General</option>
                        <option>Email</option>
                        <option>Phone</option>
                        <option>Social</option>
                    </select>
                    <button onClick={generateQueries}>Generate</button>
                </div>

                {queries.length > 0 && (
                    <div className="query-results">
                        {queries.map((q, index) => (
                            <div className="query-box" key={index}>
                                <div>
                                    <strong>{q.title}</strong>
                                    <p>{q.query}</p>
                                </div>
                                <div className="query-actions">
                                    <button onClick={() => copyQuery(q.query)}>Copy</button>
                                    <a href={q.url} target="_blank" rel="noreferrer">Search</a>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {savedPersons.length > 0 && (
                    <div className="query-results">
                        <h3>Saved Person Records</h3>
                        {savedPersons.map((person) => (
                            <div className="query-box" key={person.id}>
                                <div>
                                    <strong>{cleanField(person.fullName)}</strong>
                                    <p>
                                        {[cleanField(person.jobTitle, ""), cleanField(person.company, "")]
                                            .filter(Boolean)
                                            .map(v => v.length > 40 ? v.substring(0, 40) + "…" : v)
                                            .join(" — ") || "No details"}
                                    </p>
                                </div>
                                <div className="query-actions">
                                    <a href={`/person/${person.id}`} target="_blank" rel="noreferrer">Open</a>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {linkedInLoading && <p className="empty-text">Loading LinkedIn OSINT results...</p>}

                {linkedInResults.length > 0 && (
                    <div className="query-results">
                        <h3>LinkedIn OSINT Results</h3>
                        {linkedInResults.map((item, index) => (
                            <div className="query-box" key={index}>
                                <div>
                                    <strong>{item.title}</strong>
                                    <p>{item.snippet}</p>
                                    <small>{item.url}</small>
                                </div>
                                <div className="query-actions">
                                    <a href={item.url} target="_blank" rel="noreferrer">Open</a>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            <section className="card">
                <h2>Cases</h2>
                {cases.length === 0 ? (
                    <p className="empty-text">No cases found.</p>
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                            <tr>
                                <th>ID</th>
                                <th>Title</th>
                                <th>Status</th>
                                <th>Description</th>
                                <th>Created At</th>
                                <th>Actions</th>
                            </tr>
                            </thead>
                            <tbody>
                            {cases.map((c) => (
                                <tr key={c.id}>
                                    <td>{c.id}</td>
                                    <td>
                                        <Link className="case-link" to={`/case/${c.id}`}>{c.title}</Link>
                                    </td>
                                    <td>
                                        <span className={`status-pill ${c.status}`}>{c.status}</span>
                                    </td>
                                    <td>{c.description}</td>
                                    <td>{formatDate(c.createdAt)}</td>
                                    <td>
                                        <div className="action-row">
                                            <button className="edit-btn" onClick={() => editCase(c)}>Edit</button>
                                            <button className="delete-btn" onClick={() => deleteCase(c.id)}>Delete</button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
}

function CaseDetails() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [caseData, setCaseData] = useState(null);
    const [people, setPeople] = useState([]);

    // enrich / auto-fill state
    const [enrichSearch, setEnrichSearch] = useState("");
    const [enriching, setEnriching] = useState(false);
    const [enrichError, setEnrichError] = useState(null);
    const [enrichDone, setEnrichDone] = useState(false);
    const [searchLocation, setSearchLocation] = useState("");
    const [searchOrganization, setSearchOrganization] = useState("");
    const [searchProfileUrl, setSearchProfileUrl] = useState("");
    const [candidates, setCandidates] = useState([]);
    const [searchCompleted, setSearchCompleted] = useState(false);

    const emptyForm = {
        firstName: "",
        lastName: "",
        fullName: "",
        company: "",
        jobTitle: "",
        location: "",
        email: "",
        phoneNumber: "",
        profilePhotoUrl: "",
        sourceUrl: "",
        sourceType: "LINKEDIN",
        collectedText: "",
        notes: "",
        confidenceScore: 1,
    };

    const [personForm, setPersonForm] = useState(emptyForm);

    useEffect(() => {
        loadCase();
        loadPeople();
    }, [id]);

    async function loadCase() {
        const data = await apiFetch(`/cases/${id}`);
        setCaseData(data);
    }

    async function loadPeople() {
        const data = await apiFetch(`/person-records/case/${id}`);
        setPeople(Array.isArray(data) ? data : []);
    }

    // Search person by name → return candidates for manual selection
    async function handleEnrichAndFill() {
        if (enriching || !enrichSearch.trim()) return;

        setEnriching(true);
        setEnrichError(null);
        setEnrichDone(false);
        setCandidates([]);
        setSearchCompleted(false);

        try {
            const res = await fetch(`${API}/ai/search-candidates`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${localStorage.getItem("token")}`
                },
                body: JSON.stringify({
                    name: enrichSearch.trim(),
                    location: searchLocation.trim(),
                    organization: searchOrganization.trim(),
                    profileUrl: searchProfileUrl.trim()
                })
            });

            if (!res.ok) {
                throw new Error(`Backend HTTP ${res.status}`);
            }

            const result = await res.json();

            if (result.error) {
                throw new Error(result.error);
            }

            setCandidates(
                Array.isArray(result.candidates)
                    ? result.candidates.filter(
                        p => p && typeof p.fullName === "string"
                    )
                    : []
            );

            setSearchCompleted(true);

        } catch (err) {
            setEnrichError("Search failed: " + err.message);
        } finally {
            setEnriching(false);
        }
    }

    function handleSelectCandidate(person) {
        setPersonForm({
            ...emptyForm,
            firstName: person.firstName || "",
            lastName: person.lastName || "",
            fullName: person.fullName || "",
            company: person.company || "",
            jobTitle: person.jobTitle || "",
            location: person.location || "",
            sourceUrl: /^https?:\/\//i.test(person.sourceUrl || "")
                ? person.sourceUrl : "",
            sourceType: [
                "LINKEDIN", "GITHUB", "GOOGLE", "PDF", "OTHER"
            ].includes(person.sourceType)
                ? person.sourceType : "OTHER",
            collectedText: person.collectedText || "",
            notes: "Selected by user. Source information requires verification.",
            confidenceScore: 0
        });

        setEnrichDone(true);

        setTimeout(() => {
            document.getElementById("person-form-section")
                ?.scrollIntoView({ behavior: "smooth" });
        }, 150);
    }

    async function savePerson() {
        const fullName =
            personForm.fullName ||
            `${personForm.firstName} ${personForm.lastName}`.trim();

        if (!fullName) {
            alert("Person name is required");
            return;
        }

        await apiFetch("/person-records", {
            method: "POST",
            body: JSON.stringify({
                ...personForm,
                caseId: Number(id),
                fullName,
            }),
        });

        setPersonForm(emptyForm);
        setEnrichSearch("");
        setEnrichDone(false);
        loadPeople();
    }

    async function deletePerson(personId) {
        if (!window.confirm("Delete person?")) return;
        await apiFetch(`/person-records/${personId}`, { method: "DELETE" });
        loadPeople();
    }

    function exportReport() {
        window.open(`${API}/reports/case/${id}/pdf`, "_blank");
    }

    if (!caseData) {
        return (
            <div className="page">
                <p className="empty-text">Loading case...</p>
            </div>
        );
    }

    return (
        <div className="page">
            <button className="back-btn" onClick={() => navigate("/")}>
                ← Back to Dashboard
            </button>

            <section className="case-detail-card">
                <h1>{caseData.title}</h1>
                <div className="detail-grid">
                    <div className="detail-box">
                        <h3>Case ID</h3>
                        <p>{caseData.id}</p>
                    </div>
                    <div className="detail-box">
                        <h3>Status</h3>
                        <p>{caseData.status}</p>
                    </div>
                    <div className="detail-box">
                        <h3>Created At</h3>
                        <p>{formatDate(caseData.createdAt)}</p>
                    </div>
                </div>
                <div className="detail-description">
                    <h3>Case Description</h3>
                    <p>{caseData.description}</p>
                </div>
                <button className="wide-blue-btn" onClick={exportReport}>
                    Export Investigation PDF Report
                </button>
            </section>

            {/* ── AI Person Search & Identity Selection ── */}
            <section className="card">
                <h2>🔍 AI Person Search & Identity Selection</h2>

                <p className="empty-text">
                    Find potential matches and select the correct person.
                </p>

                <div className="person-form">
                    <input
                        placeholder="Full name"
                        value={enrichSearch}
                        onChange={e => setEnrichSearch(e.target.value)}
                    />

                    <input
                        placeholder="Country or city (optional)"
                        value={searchLocation}
                        onChange={e => setSearchLocation(e.target.value)}
                    />

                    <input
                        placeholder="Company or university (optional)"
                        value={searchOrganization}
                        onChange={e => setSearchOrganization(e.target.value)}
                    />

                    <input
                        placeholder="Known profile URL (optional)"
                        value={searchProfileUrl}
                        onChange={e => setSearchProfileUrl(e.target.value)}
                    />

                    <button
                        onClick={handleEnrichAndFill}
                        disabled={enriching}
                    >
                        {enriching
                            ? "Searching..."
                            : "🔍 Find Potential Matches"}
                    </button>
                </div>

                {enrichError && (
                    <p className="warn-text">{enrichError}</p>
                )}

                {searchCompleted && candidates.length === 0 && (
                    <p className="warn-text">
                        No matches found. Try additional search details.
                    </p>
                )}

                {candidates.length > 0 && (
                    <div className="query-results">
                        <h3>Potential Matches ({candidates.length})</h3>

                        {candidates.map((person, index) => (
                            <div
                                className="query-box"
                                key={index}
                                style={{
                                    flexDirection: "column",
                                    alignItems: "flex-start",
                                    gap: "10px"
                                }}
                            >
                                <h3>{person.fullName}</h3>

                                <p>Company: {person.company || "Unknown"}</p>
                                <p>Job title: {person.jobTitle || "Unknown"}</p>
                                <p>Location: {person.location || "Unknown"}</p>

                                <p>{person.collectedText}</p>

                                {/^https?:\/\//i.test(person.sourceUrl || "") && (
                                    <a
                                        href={person.sourceUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ color: "#38bdf8" }}
                                    >
                                        Open Original Source
                                    </a>
                                )}

                                <button
                                    onClick={() => handleSelectCandidate(person)}
                                >
                                    ✓ Select This Person & Auto-Fill
                                </button>
                            </div>
                        ))}

                        <button onClick={() => {
                            setCandidates([]);
                            setSearchCompleted(false);
                            setEnrichDone(false);
                            setPersonForm(emptyForm);
                            setEnrichError("Refine your search and try again.");
                        }}>
                            ✕ None of These Are Correct
                        </button>
                    </div>
                )}

                {enrichDone && (
                    <p className="good-text">
                        ✓ Person selected. Review the fields before saving.
                    </p>
                )}
            </section>

            {/* ── Search & Save from LinkedIn/DuckDuckGo ── */}
            <section className="card">
                <h2>🌐 Search Online & Auto-Save to Case</h2>
                <p className="empty-text" style={{ marginBottom: "1rem" }}>
                    Search LinkedIn profiles via DuckDuckGo and automatically save found people directly to this case.
                </p>

                <SearchAndSaveSection caseId={id} onSaved={loadPeople} />
            </section>

            {/* ── Add Person Form (auto-filled or manual) ── */}
            <section className="card" id="person-form-section">
                <h2>Add Person Profile</h2>

                <div className="person-form">
                    {[
                        ["firstName", "First name"],
                        ["lastName", "Last name"],
                        ["fullName", "Full name"],
                        ["company", "Company"],
                        ["jobTitle", "Job title"],
                        ["location", "Location"],
                        ["email", "Email"],
                        ["phoneNumber", "Phone number"],
                        ["profilePhotoUrl", "Profile photo URL"],
                        ["sourceUrl", "Source URL"],
                    ].map(([name, placeholder]) => (
                        <input
                            key={name}
                            placeholder={placeholder}
                            value={personForm[name]}
                            onChange={(e) =>
                                setPersonForm({ ...personForm, [name]: e.target.value })
                            }
                        />
                    ))}

                    <select
                        value={personForm.sourceType}
                        onChange={(e) =>
                            setPersonForm({ ...personForm, sourceType: e.target.value })
                        }
                    >
                        <option>LINKEDIN</option>
                        <option>GITHUB</option>
                        <option>GOOGLE</option>
                        <option>PDF</option>
                        <option>OTHER</option>
                    </select>

                    <input
                        type="number"
                        min="0"
                        max="1"
                        step="0.1"
                        value={personForm.confidenceScore}
                        onChange={(e) =>
                            setPersonForm({
                                ...personForm,
                                confidenceScore: Number(e.target.value),
                            })
                        }
                    />

                    <textarea
                        placeholder="Collected public text / summary"
                        value={personForm.collectedText}
                        onChange={(e) =>
                            setPersonForm({ ...personForm, collectedText: e.target.value })
                        }
                    />

                    <textarea
                        placeholder="Analyst notes"
                        value={personForm.notes}
                        onChange={(e) =>
                            setPersonForm({ ...personForm, notes: e.target.value })
                        }
                    />

                    <button onClick={savePerson}>Save Person to Database</button>
                </div>
            </section>

            {/* ── Consolidated Case AI Analysis ── */}
            <section className="card">
                <h2>🧠 Case Intelligence Report</h2>
                <p className="empty-text" style={{ marginBottom: "1rem" }}>
                    Run a consolidated AI analysis across all people connected to this case.
                </p>
                <CaseAnalysisSection caseId={id} />
            </section>

            <section className="card">
                <h2>People Connected to This Case</h2>

                {people.length === 0 ? (
                    <p className="empty-text">No people connected to this case yet.</p>
                ) : (
                    <div className="people-grid">
                        {people.map((person) => (
                            <div className="person-card" key={person.id}>
                                <div className="photo-box">
                                    <PhotoBox
                                        photoUrl={person.profilePhotoUrl}
                                        fullName={person.fullName}
                                        size="large"
                                    />
                                </div>
                                <h3>{person.fullName}</h3>
                                <p>{person.jobTitle}</p>
                                <p>{person.company}</p>
                                <p>{person.location}</p>
                                <div className="person-actions">
                                    <Link to={`/person/${person.id}`}>View Details</Link>
                                    <button onClick={() => deletePerson(person.id)}>Delete</button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}

function PersonDetails() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [person, setPerson] = useState(null);
    const [verifyResult, setVerifyResult] = useState(null);
    const [verifying, setVerifying] = useState(false);
    const [revealed, setRevealed] = useState(false);

    // AI analysis state — uses existing /api/ai/analyze/person/{id}
    const [report, setReport] = useState(null);
    const [analyzing, setAnalyzing] = useState(false);
    const [analyzeError, setAnalyzeError] = useState(null);

    useEffect(() => {
        loadPerson();
    }, [id]);

    async function loadPerson() {
        try {
            const data = await apiFetch(`/person-records/${id}`);
            setPerson(data);
        } catch (err) {
            console.error(err);
            alert("Failed to load person record");
        }
    }

    async function verifyBlockchain() {
        try {
            setVerifying(true);
            const data = await verifyPersonBlockchain(id);
            setVerifyResult(data);
            await loadPerson();
        } catch (err) {
            console.error(err);
            alert("Blockchain verification failed");
        } finally {
            setVerifying(false);
        }
    }

    // Uses your existing Groq-powered backend endpoint
    async function analyzePerson() {
        setAnalyzing(true);
        setReport(null);
        setAnalyzeError(null);

        try {
            const data = await apiFetch(`/ai/analyze/person/${id}`, {
                method: "POST",
            });

            // backend returns AiPersonAnalysisResponse
            setReport(data);
        } catch (err) {
            console.error("Analysis failed:", err);
            setAnalyzeError("Analysis failed. Please try again.");
        } finally {
            setAnalyzing(false);
        }
    }

    function shortHash(value) {
        if (!value) return "N/A";
        if (value.length <= 22) return value;
        return `${value.substring(0, 14)}...${value.substring(value.length - 10)}`;
    }

    function cleanField(value, fallback = "N/A") {
        if (!value) return fallback;
        if (!revealed) return "••••••••";
        return value;
    }

    // Helper to clean summary text (no truncation — full AI output)
    function getCleanSummary(summary) {
        if (!summary) return "No summary available.";

        return summary.replace(/\*\*/g, "").trim();
    }

    // Parse confidenceAssessment into named parts (pipe-separated)
    // Kept for backward compatibility with older backend responses
    function parseAssessment(assessment) {
        if (!assessment) return { professionalIdentity: "", careerSummary: "", digitalFootprint: "", dataQuality: "" };

        const sections = assessment.split("|").map(s => s.trim()).filter(Boolean);
        return {
            professionalIdentity: sections[0] || "",
            careerSummary: sections[1] || "",
            digitalFootprint: sections[2] || "",
            dataQuality: sections[3] || ""
        };
    }

    if (!person) {
        return (
            <div className="page">
                <p className="empty-text">Loading person...</p>
            </div>
        );
    }

    const completeness = Math.min(
        100,
        Math.max(0, report?.dataCompleteness ?? 0)
    );

    const legacyAssessment = parseAssessment(
        report?.confidenceAssessment
    );

    const assessment = {
        professionalIdentity:
            report?.professionalIdentity || legacyAssessment.professionalIdentity,

        careerSummary:
            report?.careerSummary || legacyAssessment.careerSummary,

        educationSummary:
            report?.educationSummary || "",

        digitalFootprint:
            report?.digitalFootprint || legacyAssessment.digitalFootprint,

        dataQuality:
            report?.dataQuality || legacyAssessment.dataQuality,

        sourceAssessment:
            report?.sourceAssessment || ""
    };

    const availableFields = report?.availableFields || [];
    const missingFields = report?.missingFields || [];
    const informationGaps = report?.informationGaps || [];
    const recommendedSteps = report?.recommendedSteps || [];

    const totalFields = availableFields.length + missingFields.length;

    const sourceUrl = /^https?:\/\//i.test(report?.sourceUrl || "")
        ? report.sourceUrl
        : "";

    const role = getUserRole();
    const isAdmin = role === "ADMIN";

    return (
        <div className="page">
            <button className="back-btn" onClick={() => navigate(-1)}>
                ← Back
            </button>

            <section className="case-detail-card">
                <div className="person-detail-header">
                    <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "1rem" }}>
                        {isAdmin ? (
                            <img
                                src={person.profilePhotoUrl && person.profilePhotoUrl.startsWith("http")
                                    ? person.profilePhotoUrl
                                    : `https://ui-avatars.com/api/?name=${encodeURIComponent(person.fullName || "?")}&background=1a73e8&color=fff&size=96&bold=true&rounded=true`}
                                alt={person.fullName}
                                style={{ width: "80px", height: "80px", borderRadius: "50%", border: "3px solid #1a73e8", objectFit: "cover" }}
                                onError={(e) => {
                                    e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(person.fullName || "?")}&background=1a73e8&color=fff&size=96&bold=true&rounded=true`;
                                }}
                            />
                        ) : (
                            <div style={{
                                width: "80px", height: "80px", borderRadius: "50%",
                                background: "linear-gradient(135deg, #1a1a2e, #16213e)",
                                display: "flex", flexDirection: "column",
                                alignItems: "center", justifyContent: "center",
                                border: "3px solid #666"
                            }}>
                                <span style={{ fontSize: "28px" }}>🔒</span>
                                <span style={{ fontSize: "9px", color: "#888" }}>Upgrade</span>
                            </div>
                        )}
                    </div>
                    <div>
                        <h1>{person.fullName}</h1>
                        <p className="subtitle-soft">
                            Secure OSINT person profile with encrypted storage and blockchain
                            integrity validation.
                        </p>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "10px" }}>
                        <div
                            className={
                                person.blockchainVerified
                                    ? "blockchain-status verified"
                                    : "blockchain-status pending"
                            }
                        >
                            {person.blockchainVerified ? "Blockchain Verified" : "Not Verified"}
                        </div>

                        <button
                            className={revealed ? "delete-btn" : "edit-btn"}
                            onClick={() => setRevealed(!revealed)}
                        >
                            {revealed ? "🔒 Hide Fields" : "🔓 Reveal All Fields"}
                        </button>
                    </div>
                </div>

                <div className="detail-grid">
                    <div className="detail-box">
                        <h3>Company</h3>
                        <p>{cleanField(person.company)}</p>
                    </div>
                    <div className="detail-box">
                        <h3>Job Title</h3>
                        <p>{cleanField(person.jobTitle)}</p>
                    </div>
                    <div className="detail-box">
                        <h3>Location</h3>
                        <p>{cleanField(person.location)}</p>
                    </div>
                </div>

                <div className="detail-description">
                    <h3>Contact</h3>
                    <p>Email: {cleanField(person.email)}</p>
                    <p>Phone: {cleanField(person.phoneNumber)}</p>
                    <p>Source: {cleanField(person.sourceUrl)}</p>
                </div>

                <div className="detail-description">
                    <h3>Collected Text</h3>
                    <p>{cleanField(person.collectedText)}</p>
                </div>

                <div className="detail-description">
                    <h3>Analyst Notes</h3>
                    <p>{cleanField(person.notes)}</p>
                </div>

                <div className="blockchain-card">
                    <div className="blockchain-title-row">
                        <div>
                            <h2>Blockchain Integrity</h2>
                            <p>
                                This section validates that the saved person record still matches
                                the stored blockchain integrity hash.
                            </p>
                        </div>
                        <button
                            className="verify-btn"
                            onClick={verifyBlockchain}
                            disabled={verifying || !person.blockchainHash}
                        >
                            {verifying ? "Verifying..." : "Verify Blockchain"}
                        </button>
                    </div>

                    {!person.blockchainHash && (
                        <p className="warn-text">
                            Blockchain hash not created yet. Save or create a new person record first.
                        </p>
                    )}

                    <div className="blockchain-grid">
                        <div className="blockchain-box">
                            <h3>Status</h3>
                            <p className={person.blockchainVerified ? "good-text" : "warn-text"}>
                                {person.blockchainVerified ? "Integrity Verified" : "Pending Verification"}
                            </p>
                        </div>
                        <div className="blockchain-box">
                            <h3>Record Hash</h3>
                            <p title={person.blockchainHash || ""}>{shortHash(person.blockchainHash)}</p>
                        </div>
                        <div className="blockchain-box">
                            <h3>Transaction Hash</h3>
                            <p title={person.blockchainTxHash || ""}>{shortHash(person.blockchainTxHash)}</p>
                        </div>
                    </div>

                    {verifyResult && (
                        <div className={verifyResult.verified ? "verify-result success" : "verify-result failed"}>
                            <strong>
                                {verifyResult.verified ? "Verification Successful" : "Verification Failed"}
                            </strong>
                            <p>{verifyResult.message}</p>
                        </div>
                    )}
                </div>

                {/* ── Professional AI Intelligence Report ── */}
                <div className="intelligence-report">

                    <div className="intelligence-header">
                        <div>
                            <span className="intelligence-eyebrow">
                                OSINT INVESTIGATION SYSTEM
                            </span>

                            <h2>Intelligence Assessment Report</h2>

                            <p>
                                AI-assisted analysis of collected professional
                                information and public-source evidence.
                            </p>
                        </div>

                        <button
                            className="verify-btn"
                            onClick={analyzePerson}
                            disabled={analyzing}
                        >
                            {analyzing
                                ? "Analyzing..."
                                : report
                                    ? "↻ Re-Analyze"
                                    : "⚙ Analyze Person"}
                        </button>
                    </div>

                    {analyzing && (
                        <div className="intelligence-loading">
                            <div className="intelligence-spinner" />

                            <h3>Generating Intelligence Report</h3>

                            <p>
                                Analyzing collected information,
                                professional background and information gaps.
                            </p>
                        </div>
                    )}

                    {analyzeError && (
                        <div className="intelligence-error" role="alert">
                            {analyzeError}
                        </div>
                    )}

                    {report && !analyzing && (
                        <div className="intelligence-content">

                            {/* Report metrics */}

                            <div className="intelligence-metrics">

                                <div className="intelligence-metric">
                                    <span>Data Completeness</span>

                                    <strong className="intelligence-score">
                                        {completeness}%
                                    </strong>

                                    <div
                                        className="intelligence-progress"
                                        role="progressbar"
                                        aria-label="Data completeness"
                                        aria-valuenow={completeness}
                                        aria-valuemin={0}
                                        aria-valuemax={100}
                                    >
                                        <div
                                            style={{
                                                width: `${completeness}%`
                                            }}
                                        />
                                    </div>

                                    <small>
                                        Measures information availability,
                                        not accuracy.
                                    </small>
                                </div>

                                <div className="intelligence-metric">
                                    <span>Available Fields</span>

                                    <strong>
                                        {totalFields > 0
                                            ? `${availableFields.length}/${totalFields}`
                                            : "N/A"}
                                    </strong>

                                    <small>
                                        Populated professional information
                                    </small>
                                </div>

                                <div className="intelligence-metric">
                                    <span>Missing Fields</span>

                                    <strong>
                                        {totalFields > 0
                                            ? missingFields.length
                                            : "N/A"}
                                    </strong>

                                    <small>
                                        Information requiring further research
                                    </small>
                                </div>

                                <div className="intelligence-metric">
                                    <span>Source Verification</span>

                                    <strong className="intelligence-warning">
                                        Pending
                                    </strong>

                                    <small>
                                        Independent review required
                                    </small>
                                </div>

                            </div>

                            {/* Expandable completeness details */}

                            {totalFields > 0 && (
                                <details className="intelligence-section">
                                    <summary>
                                        View Data Completeness Breakdown
                                    </summary>

                                    <div className="intelligence-grid">

                                        <div>
                                            <h4>Available Information</h4>

                                            {availableFields.length > 0 ? (
                                                <ul className="intelligence-available">
                                                    {availableFields.map((field, i) => (
                                                        <li key={i}>✓ {field}</li>
                                                    ))}
                                                </ul>
                                            ) : (
                                                <p>No populated fields.</p>
                                            )}
                                        </div>

                                        <div>
                                            <h4>Missing Information</h4>

                                            {missingFields.length > 0 ? (
                                                <ul className="intelligence-missing">
                                                    {missingFields.map((field, i) => (
                                                        <li key={i}>— {field}</li>
                                                    ))}
                                                </ul>
                                            ) : (
                                                <p>All measured fields are populated.</p>
                                            )}
                                        </div>

                                    </div>
                                </details>
                            )}

                            {/* Executive summary */}

                            <div className="intelligence-section">
                                <h3>01 — Executive Summary</h3>

                                <p>{getCleanSummary(report.summary)}</p>
                            </div>

                            {/* Professional assessment */}

                            <div className="intelligence-grid">

                                <div className="intelligence-section">
                                    <h3>02 — Professional Identity</h3>

                                    <p>
                                        {assessment.professionalIdentity ||
                                            "Insufficient public data available."}
                                    </p>
                                </div>

                                <div className="intelligence-section">
                                    <h3>03 — Career & Experience</h3>

                                    <p>
                                        {assessment.careerSummary ||
                                            "Insufficient public data available."}
                                    </p>
                                </div>

                                <div className="intelligence-section">
                                    <h3>04 — Education & Qualifications</h3>

                                    <p>
                                        {assessment.educationSummary ||
                                            "Insufficient public data available."}
                                    </p>
                                </div>

                                <div className="intelligence-section">
                                    <h3>05 — Digital Footprint</h3>

                                    <p>
                                        {assessment.digitalFootprint ||
                                            "Insufficient public data available."}
                                    </p>
                                </div>

                            </div>

                            {/* Skills */}

                            <div className="intelligence-section">
                                <h3>06 — Skills & Competencies</h3>

                                {report.keyTraits?.length > 0 ? (
                                    <div className="intelligence-skills">
                                        {report.keyTraits.map((skill, i) => (
                                            <span key={i}>{skill}</span>
                                        ))}
                                    </div>
                                ) : (
                                    <p>
                                        No supported professional skills
                                        identified from the supplied information.
                                    </p>
                                )}
                            </div>

                            {/* Evidence and sources */}

                            <div className="intelligence-section">
                                <h3>07 — Evidence & Source Assessment</h3>

                                <p>
                                    {assessment.sourceAssessment ||
                                        "Source reliability requires manual review."}
                                </p>

                                {sourceUrl ? (
                                    <div className="intelligence-source">

                                        <span className="intelligence-source-label">
                                            Stored Source Reference
                                        </span>

                                        {revealed ? (
                                            <a
                                                href={sourceUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                            >
                                                {sourceUrl}
                                            </a>
                                        ) : (
                                            <p>
                                                Reveal fields to access the source URL.
                                            </p>
                                        )}

                                        <small>
                                            Source reference has not been
                                            independently verified by this analysis.
                                        </small>
                                    </div>
                                ) : (
                                    <p className="intelligence-warning">
                                        No valid source URL available.
                                    </p>
                                )}
                            </div>

                            {/* Information quality */}

                            <div className="intelligence-section">
                                <h3>08 — Information Quality Assessment</h3>

                                <p>
                                    {assessment.dataQuality ||
                                        "Information quality requires further review."}
                                </p>

                                {informationGaps.length > 0 && (
                                    <>
                                        <h4>Identified Information Gaps</h4>

                                        <ul className="intelligence-list">
                                            {informationGaps.map((gap, i) => (
                                                <li key={i}>{gap}</li>
                                            ))}
                                        </ul>
                                    </>
                                )}
                            </div>

                            {/* Recommended actions */}

                            <div className="intelligence-section">
                                <h3>09 — Recommended Investigation Steps</h3>

                                {recommendedSteps.length > 0 ? (
                                    <ol className="intelligence-list">
                                        {recommendedSteps.map((step, i) => (
                                            <li key={i}>{step}</li>
                                        ))}
                                    </ol>
                                ) : (
                                    <p>
                                        {report.recommendations ||
                                            "Review and cross-reference original sources."}
                                    </p>
                                )}
                            </div>

                            {/* Report disclaimer */}

                            <div className="intelligence-footer">
                                <strong>Analytical Disclaimer</strong>

                                <p>
                                    This report is generated using AI from supplied
                                    profile information. It does not establish
                                    identity, factual accuracy or source authenticity.
                                    All findings require human review before being
                                    treated as verified intelligence.
                                </p>
                            </div>

                        </div>
                    )}

                </div>

                {/* ── Admin-only message ── */}
                {!isAdmin && (
                    <div className="warn-text" style={{ textAlign: "center", marginTop: "1rem", padding: "0.75rem", background: "#fff3cd", borderRadius: "8px" }}>
                        🔒 <strong>Upgrade to Admin</strong> to view and edit all fields
                    </div>
                )}
            </section>
        </div>
    );
}

function AdminAuditLogs() {
    const [logs, setLogs] = useState([]);
    const [actor, setActor] = useState("");
    const [action, setAction] = useState("");
    const [page, setPage] = useState(0);

    useEffect(() => {
        loadLogs();
    }, [page]);

    async function loadLogs() {
        try {
            const query = new URLSearchParams();
            query.set("page", page);
            query.set("size", 25);
            if (actor.trim()) query.set("actor", actor.trim());
            if (action.trim()) query.set("action", action.trim());
            const data = await apiFetch(`/audit-logs?${query.toString()}`);
            setLogs(data.content || []);
        } catch (err) {
            console.error(err);
            setLogs([]);
        }
    }

    return (
        <div className="page">
            <section className="case-detail-card">
                <h1>Admin Security Dashboard</h1>
                <div className="detail-description">
                    <h3>Audit Monitoring</h3>
                    <p>
                        Track authentication, MFA verification, record creation, updates,
                        deletes, imports, exports, and other system activity.
                    </p>
                </div>
            </section>

            <section className="card">
                <h2>Audit Log Filters</h2>
                <div className="query-row">
                    <input
                        placeholder="Filter by actor / username"
                        value={actor}
                        onChange={(e) => setActor(e.target.value)}
                    />
                    <select value={action} onChange={(e) => setAction(e.target.value)}>
                        <option value="">All Actions</option>
                        <option value="LOGIN">LOGIN</option>
                        <option value="REGISTER">REGISTER</option>
                        <option value="CREATE">CREATE</option>
                        <option value="UPDATE">UPDATE</option>
                        <option value="DELETE">DELETE</option>
                        <option value="SEARCH">SEARCH</option>
                        <option value="IMPORT">IMPORT</option>
                        <option value="EXPORT">EXPORT</option>
                    </select>
                    <button onClick={() => { setPage(0); loadLogs(); }}>Apply Filter</button>
                    <button className="edit-btn" onClick={() => {
                        setActor("");
                        setAction("");
                        setPage(0);
                        setTimeout(loadLogs, 100);
                    }}>Reset</button>
                </div>
            </section>

            <section className="card">
                <h2>System Audit Logs</h2>
                {logs.length === 0 ? (
                    <p className="empty-text">No audit logs found.</p>
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                            <tr>
                                <th>Time</th>
                                <th>Actor</th>
                                <th>Action</th>
                                <th>Entity</th>
                                <th>ID</th>
                                <th>Details</th>
                            </tr>
                            </thead>
                            <tbody>
                            {logs.map((log) => (
                                <tr key={log.id}>
                                    <td>{formatDate(log.timestamp)}</td>
                                    <td>{log.actor || "unknown"}</td>
                                    <td>
                                        <span className={`status-pill audit-${log.action}`}>{log.action}</span>
                                    </td>
                                    <td>{log.entityType}</td>
                                    <td>{log.entityId || "-"}</td>
                                    <td>{log.detail}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <div className="audit-pagination">
                    <button disabled={page === 0} onClick={() => setPage(Math.max(0, page - 1))}>Previous</button>
                    <span>Page {page + 1}</span>
                    <button onClick={() => setPage(page + 1)}>Next</button>
                </div>
            </section>
        </div>
    );
}

function cleanField(value, fallback = "N/A") {
    if (!value) return fallback;
    if (String(value).startsWith("v1:")) return fallback;
    return value;
}

function normalizeText(text) {
    return text
        .replaceAll("ą", "a").replaceAll("č", "c").replaceAll("ę", "e")
        .replaceAll("ė", "e").replaceAll("į", "i").replaceAll("š", "s")
        .replaceAll("ų", "u").replaceAll("ū", "u").replaceAll("ž", "z")
        .replaceAll("Ą", "A").replaceAll("Č", "C").replaceAll("Ę", "E")
        .replaceAll("Ė", "E").replaceAll("Į", "I").replaceAll("Š", "S")
        .replaceAll("Ų", "U").replaceAll("Ū", "U").replaceAll("Ž", "Z");
}

function formatDate(value) {
    if (!value) return "";
    return String(value).replace("T", "\n");
}

export default function App() {
    const [isLoggedIn, setIsLoggedIn] = useState(
        !!localStorage.getItem("token")
    );

    if (!isLoggedIn) {
        return <AuthPage onAuth={() => setIsLoggedIn(true)} />;
    }

    return (
        <BrowserRouter>
            <TopUserBar onLogout={() => setIsLoggedIn(false)} />
            <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/case/:id" element={<CaseDetails />} />
                <Route path="/person/:id" element={<PersonDetails />} />
                <Route path="/admin/audit-logs" element={<AdminAuditLogs />} />
            </Routes>
        </BrowserRouter>
    );
}