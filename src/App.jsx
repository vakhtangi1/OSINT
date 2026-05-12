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

    // Search person by name → auto-fill all form fields
    async function handleEnrichAndFill() {
        if (!enrichSearch.trim()) {
            alert("Enter a person name to search");
            return;
        }
        setEnriching(true);
        setEnrichError(null);
        setEnrichDone(false);
        try {
            const result = await enrichPersonByName(enrichSearch.trim());

            setPersonForm({
                firstName:       result.firstName       || "",
                lastName:        result.lastName        || "",
                fullName:        result.fullName        || enrichSearch.trim(),
                company:         result.company         || "",
                jobTitle:        result.jobTitle        || "",
                location:        result.location        || "",
                email:           result.email           || "",
                phoneNumber:     result.phoneNumber     || "",
                profilePhotoUrl: result.profilePhotoUrl || "",
                sourceUrl:       result.sourceUrl       || "",
                sourceType:      result.sourceType      || "LINKEDIN",
                collectedText:   result.collectedText   || "",
                notes:           result.notes           || "",
                confidenceScore: result.confidenceScore ?? 0.8,
            });

            setEnrichDone(true);

            // scroll to the filled form
            setTimeout(() => {
                document.getElementById("person-form-section")?.scrollIntoView({ behavior: "smooth" });
            }, 150);
        } catch (err) {
            console.error(err);
            setEnrichError("Search failed. Make sure the backend is running and Groq API key is set.");
        } finally {
            setEnriching(false);
        }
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

            {/* ── Search & Auto-Fill inside Case ── */}
            <section className="card">
                <h2>🔍 Search &amp; Auto-Fill Person</h2>
                <p className="empty-text" style={{ marginBottom: "1rem" }}>
                    Type a person's name — AI will search LinkedIn, GitHub, Google and automatically fill all fields below.
                </p>

                <div className="query-row">
                    <input
                        placeholder="Enter full name (e.g. Jonas Jonaitis, Elon Musk...)"
                        value={enrichSearch}
                        onChange={(e) => {
                            setEnrichSearch(e.target.value);
                            setEnrichDone(false);
                        }}
                        onKeyDown={(e) => e.key === "Enter" && handleEnrichAndFill()}
                    />
                    <button onClick={handleEnrichAndFill} disabled={enriching}>
                        {enriching ? "Searching..." : "🔍 Search & Auto-Fill"}
                    </button>
                </div>

                {enriching && (
                    <p className="empty-text" style={{ marginTop: "1rem" }}>
                        AI is searching public sources for this person... please wait.
                    </p>
                )}

                {enrichError && (
                    <p className="warn-text" style={{ marginTop: "0.75rem" }}>{enrichError}</p>
                )}

                {enrichDone && !enriching && (
                    <div style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: "0.75rem" }}>
                        <PhotoBox
                            photoUrl={personForm.profilePhotoUrl}
                            fullName={personForm.fullName}
                            size="small"
                        />
                        <p className="good-text" style={{ margin: 0 }}>
                            ✓ All fields filled for <strong>{personForm.fullName}</strong> — review below, then save to case.
                        </p>
                    </div>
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

    // Helper to clean and shorten summary text
    function getCleanSummary(summary) {
        if (!summary) return "No summary available.";
        // Remove markdown bold/asterisks
        let cleaned = summary.replace(/\*\*/g, "");
        // If it's too long, take first 500 chars and add ellipsis
        if (cleaned.length > 600) {
            return cleaned.substring(0, 600) + "...";
        }
        return cleaned;
    }

    // Parse confidenceAssessment into named parts (pipe-separated)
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

    const completeness = Math.min(100, Math.max(0, report?.dataCompleteness ?? 0));
    const assessment = parseAssessment(report?.confidenceAssessment);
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

                {/* ── AI Intelligence Analysis Card (Clean & Structured) ── */}
                <div className="blockchain-card">
                    <div className="blockchain-title-row">
                        <div>
                            <h2>🧠 AI Intelligence Analysis</h2>
                            <p>
                                Generate a structured intelligence report from this person's
                                collected data using AI analysis.
                            </p>
                        </div>
                        <button
                            className="verify-btn"
                            onClick={analyzePerson}
                            disabled={analyzing}
                        >
                            {analyzing ? "Analyzing..." : report ? "Re-Analyze" : "⚙ Analyze Person"}
                        </button>
                    </div>

                    {analyzing && (
                        <div style={{ textAlign: "center", padding: "2rem" }}>
                            <p className="empty-text">Generating intelligence report...</p>
                        </div>
                    )}

                    {analyzeError && (
                        <p className="warn-text" style={{ textAlign: "center" }}>{analyzeError}</p>
                    )}

                    {report && !analyzing && (
                        <div style={{ marginTop: "1rem" }}>
                            {/* Summary - Clean and concise */}
                            <div className="detail-description" style={{ marginBottom: "1.5rem" }}>
                                <h3 style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                    <span>📋</span> OSINT Summary
                                </h3>
                                <p style={{ lineHeight: "1.6", fontSize: "14px" }}>
                                    {getCleanSummary(report.summary)}
                                </p>
                            </div>

                            {/* 3-Column Key Insights Grid */}
                            <div className="blockchain-grid" style={{ marginBottom: "1.5rem" }}>
                                {assessment.professionalIdentity && (
                                    <div className="blockchain-box">
                                        <h3 style={{ fontSize: "14px", marginBottom: "8px" }}>👤 Professional Identity</h3>
                                        <p style={{ fontSize: "13px", lineHeight: "1.5", color: "#555" }}>
                                            {assessment.professionalIdentity.length > 120
                                                ? assessment.professionalIdentity.substring(0, 120) + "..."
                                                : assessment.professionalIdentity}
                                        </p>
                                    </div>
                                )}
                                {assessment.careerSummary && (
                                    <div className="blockchain-box">
                                        <h3 style={{ fontSize: "14px", marginBottom: "8px" }}>💼 Career Summary</h3>
                                        <p style={{ fontSize: "13px", lineHeight: "1.5", color: "#555" }}>
                                            {assessment.careerSummary.length > 120
                                                ? assessment.careerSummary.substring(0, 120) + "..."
                                                : assessment.careerSummary}
                                        </p>
                                    </div>
                                )}
                                {assessment.digitalFootprint && (
                                    <div className="blockchain-box">
                                        <h3 style={{ fontSize: "14px", marginBottom: "8px" }}>🌐 Digital Footprint</h3>
                                        <p style={{ fontSize: "13px", lineHeight: "1.5", color: "#555" }}>
                                            {assessment.digitalFootprint.length > 120
                                                ? assessment.digitalFootprint.substring(0, 120) + "..."
                                                : assessment.digitalFootprint}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Skills Tags */}
                            {report.keyTraits?.length > 0 && (
                                <div className="detail-description" style={{ marginBottom: "1.5rem" }}>
                                    <h3 style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                        <span>🔧</span> Skills & Competencies
                                    </h3>
                                    <div className="action-row" style={{ flexWrap: "wrap", gap: "8px", marginTop: "8px" }}>
                                        {report.keyTraits.slice(0, 8).map((trait, i) => (
                                            <span key={i} className="status-pill IN_PROGRESS" style={{ fontSize: "12px" }}>
                                                {trait}
                                            </span>
                                        ))}
                                        {report.keyTraits.length > 8 && (
                                            <span className="status-pill" style={{ fontSize: "12px", opacity: 0.7 }}>
                                                +{report.keyTraits.length - 8} more
                                            </span>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Risk Factors & Data Metrics Row */}
                            <div className="blockchain-grid" style={{ marginBottom: "1.5rem" }}>
                                <div className="blockchain-box">
                                    <h3 style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                        <span>⚠️</span> Risk Factors
                                    </h3>
                                    {report.riskFactors?.length > 0 ? (
                                        <ul style={{ margin: "8px 0 0 20px", padding: 0, fontSize: "13px", color: "#d9534f" }}>
                                            {report.riskFactors.slice(0, 3).map((rf, i) => (
                                                <li key={i} style={{ marginBottom: "4px" }}>{rf}</li>
                                            ))}
                                            {report.riskFactors.length > 3 && (
                                                <li style={{ opacity: 0.7 }}>+{report.riskFactors.length - 3} more</li>
                                            )}
                                        </ul>
                                    ) : (
                                        <p className="good-text" style={{ marginTop: "8px", fontSize: "13px" }}>
                                            No significant risk factors identified.
                                        </p>
                                    )}
                                </div>

                                <div className="blockchain-box" style={{ textAlign: "center" }}>
                                    <h3 style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}>
                                        <span>📊</span> Data Completeness
                                    </h3>
                                    <div style={{ marginTop: "8px" }}>
                                        <span className={completeness >= 70 ? "good-text" : "warn-text"}
                                              style={{ fontSize: "28px", fontWeight: "bold" }}>
                                            {completeness}%
                                        </span>
                                        <div style={{
                                            width: "100%",
                                            height: "6px",
                                            background: "#e9ecef",
                                            borderRadius: "3px",
                                            marginTop: "8px",
                                            overflow: "hidden"
                                        }}>
                                            <div style={{
                                                width: `${completeness}%`,
                                                height: "100%",
                                                background: completeness >= 70 ? "#28a745" : completeness >= 40 ? "#ffc107" : "#dc3545",
                                                borderRadius: "3px"
                                            }} />
                                        </div>
                                    </div>
                                </div>

                                <div className="blockchain-box">
                                    <h3 style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                        <span>🔍</span> Data Quality Note
                                    </h3>
                                    <p style={{ fontSize: "13px", lineHeight: "1.5", marginTop: "8px", color: "#555" }}>
                                        {assessment.dataQuality || "Analysis based on available public data sources."}
                                    </p>
                                </div>
                            </div>

                            {/* Recommendations */}
                            {report.recommendations && (
                                <div className="detail-description" style={{
                                    background: "",
                                    padding: "1rem",
                                    borderRadius: "8px",
                                    marginTop: "0.5rem"
                                }}>
                                    <h3 style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                                        <span>✅</span> Recommended Next Steps
                                    </h3>
                                    <p style={{ fontSize: "13px", lineHeight: "1.6", margin: 0 }}>
                                        {report.recommendations}
                                    </p>
                                </div>
                            )}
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