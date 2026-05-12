import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import "./App.css";

// ── Get user role from localStorage ──
function getUserRole() {
    return localStorage.getItem("role") || "USER";
}

// ── Smart avatar: only admins see photos, users see nothing (lock icon will show) ──
function getAvatarUrl(photoUrl, fullName) {
    const role = getUserRole();
    const fallback = `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName || "?")}&background=1a73e8&color=fff&size=128&bold=true&rounded=true`;

    // Non-admin users don't get to see photos
    if (role !== "ADMIN") {
        return null;
    }

    if (!photoUrl || !photoUrl.startsWith("http")) return fallback;
    if (photoUrl.includes("example.com") || photoUrl.includes("placeholder")) return fallback;
    if (photoUrl.includes("ui-avatars.com")) return fallback;
    return photoUrl;
}

// ── Quick Save Person (No photos for non-admins) ──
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
            const token = localStorage.getItem("token");

            const personData = {
                caseId: parseInt(caseId),
                firstName: searchName.trim().split(" ")[0] || "",
                lastName: searchName.trim().split(" ").slice(1).join(" ") || "",
                fullName: searchName.trim(),
                jobTitle: "",
                company: "",
                location: "",
                email: "",
                phoneNumber: "",
                profilePhotoUrl: "",
                sourceUrl: "",
                sourceType: "MANUAL",
                collectedText: `Added via quick save: ${searchName.trim()}`,
                notes: "Added via quick search",
                confidenceScore: 0.5
            };

            const response = await fetch("http://localhost:8080/api/person-records", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify(personData)
            });

            if (response.ok) {
                const saved = await response.json();
                setSavedResults([saved]);
                onSaved();
                setSearchName("");
            } else {
                throw new Error("Failed to save person");
            }
        } catch (err) {
            console.error(err);
            setSaveError("Save failed: " + err.message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <>
            <div className="query-row">
                <input
                    type="text"
                    placeholder="Enter full name (e.g. Elon Musk, Bill Gates...)"
                    value={searchName}
                    onChange={(e) => setSearchName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSearchAndSave()}
                />
                <button onClick={handleSearchAndSave} disabled={saving}>
                    {saving ? "Saving..." : "💾 Quick Save Person"}
                </button>
            </div>

            {saving && <p className="empty-text" style={{ marginTop: "1rem" }}>Saving...</p>}
            {saveError && <p className="warn-text" style={{ marginTop: "0.75rem" }}>{saveError}</p>}

            {savedResults.length > 0 && !saving && (
                <div className="query-results" style={{ marginTop: "1rem" }}>
                    <p className="good-text">✓ Person saved successfully!</p>
                    {savedResults.map((p, i) => (
                        <div className="query-box" key={i}>
                            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                                <PhotoBox person={p} size="small" />
                                <div><strong>{p.fullName}</strong></div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </>
    );
}

// ── Photo Box Component (Handles role-based visibility) ──
function PhotoBox({ person, size = "large" }) {
    const role = getUserRole();
    const isAdmin = role === "ADMIN";
    const photoUrl = getAvatarUrl(person.profilePhotoUrl, person.fullName);

    const sizeStyles = size === "small"
        ? { width: "64px", height: "64px" }
        : { width: "100%", height: "100%", minHeight: "120px" };

    if (!isAdmin) {
        // Non-admin users see lock icon with upgrade message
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
                <span style={{ fontSize: size === "small" ? "28px" : "36px" }}>🔒</span>
                <span style={{
                    fontSize: size === "small" ? "9px" : "11px",
                    color: "#888",
                    textAlign: "center",
                    padding: "0 6px"
                }}>
                    Upgrade to see photos
                </span>
            </div>
        );
    }

    // Admin users see the avatar/photo
    return (
        <img
            src={photoUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(person.fullName || "?")}&background=1a73e8&color=fff&size=128&bold=true&rounded=true`}
            alt={person.fullName}
            style={{
                ...sizeStyles,
                objectFit: "cover",
                borderRadius: "12px",
                border: "1px solid #1a73e8"
            }}
            onError={(e) => {
                e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(person.fullName || "?")}&background=1a73e8&color=fff&size=128&bold=true&rounded=true`;
            }}
        />
    );
}

// ── AI Person Search & Auto-Fill ──
async function enrichPersonByName(name) {
    const token = localStorage.getItem("token");
    const res = await fetch(`http://localhost:8080/api/ai/enrich`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify({ name }),
    });

    if (!res.ok) throw new Error(`Enrich failed: ${res.status}`);
    return res.json();
}

function CaseDetails() {
    const { id } = useParams();

    const [caseData, setCaseData] = useState(null);
    const [persons, setPersons] = useState([]);

    const [enrichSearch, setEnrichSearch] = useState("");
    const [enriching, setEnriching] = useState(false);
    const [enrichError, setEnrichError] = useState(null);
    const [enrichDone, setEnrichDone] = useState(false);

    const role = getUserRole();
    const isAdmin = role === "ADMIN";

    const emptyPersonForm = {
        caseId: parseInt(id),
        firstName: "",
        lastName: "",
        fullName: "",
        jobTitle: "",
        company: "",
        location: "",
        email: "",
        phoneNumber: "",
        profilePhotoUrl: "",
        sourceUrl: "",
        sourceType: "MANUAL",
        collectedText: "",
        notes: "",
        confidenceScore: 0.5,
    };

    const [personForm, setPersonForm] = useState(emptyPersonForm);

    useEffect(() => {
        loadCase();
        loadPersons();
    }, [id]);

    const loadCase = async () => {
        const token = localStorage.getItem("token");
        const res = await fetch(`http://localhost:8080/api/cases/${id}`, {
            headers: { "Authorization": `Bearer ${token}` }
        });
        const data = await res.json();
        setCaseData(data);
    };

    const loadPersons = async () => {
        const token = localStorage.getItem("token");
        const res = await fetch(
            `http://localhost:8080/api/person-records/case/${id}`,
            { headers: { "Authorization": `Bearer ${token}` } }
        );
        const data = await res.json();
        setPersons(data);
    };

    const handleChange = (e) => {
        setPersonForm({
            ...personForm,
            [e.target.name]: e.target.value,
        });
    };

    const handleEnrichAndFill = async () => {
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
                caseId: parseInt(id),
                firstName: result.firstName || "",
                lastName: result.lastName || "",
                fullName: result.fullName || enrichSearch.trim(),
                company: result.company || "",
                jobTitle: result.jobTitle || "",
                location: result.location || "",
                email: result.email || "",
                phoneNumber: result.phoneNumber || "",
                profilePhotoUrl: "",
                sourceUrl: result.sourceUrl || "",
                sourceType: result.sourceType || "MANUAL",
                collectedText: result.collectedText || "",
                notes: result.notes || "",
                confidenceScore: result.confidenceScore ?? 0.5,
            });

            setEnrichDone(true);

            setTimeout(() => {
                document.getElementById("person-form-section")?.scrollIntoView({ behavior: "smooth" });
            }, 150);
        } catch (err) {
            console.error(err);
            setEnrichError("Search failed. Make sure the backend is running.");
        } finally {
            setEnriching(false);
        }
    };

    const savePerson = async (e) => {
        e.preventDefault();

        if (!personForm.fullName) {
            alert("Full name is required");
            return;
        }

        const token = localStorage.getItem("token");
        await fetch("http://localhost:8080/api/person-records", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`,
            },
            body: JSON.stringify(personForm),
        });

        setPersonForm(emptyPersonForm);
        setEnrichSearch("");
        setEnrichDone(false);
        loadPersons();
    };

    const importPdf = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const formData = new FormData();
        formData.append("file", file);
        const token = localStorage.getItem("token");

        await fetch(`http://localhost:8080/api/pdf-import/person/${id}`, {
            method: "POST",
            headers: { "Authorization": `Bearer ${token}` },
            body: formData,
        });

        e.target.value = "";
        loadPersons();
    };

    const deletePerson = async (personId) => {
        const confirmed = window.confirm("Delete this person record?");
        if (!confirmed) return;

        const token = localStorage.getItem("token");
        await fetch(`http://localhost:8080/api/person-records/${personId}`, {
            method: "DELETE",
            headers: { "Authorization": `Bearer ${token}` },
        });

        loadPersons();
    };

    if (!caseData) {
        return (
            <div className="container">
                <h1>Loading case...</h1>
            </div>
        );
    }

    return (
        <div className="container">
            <Link className="back-link" to="/">
                ← Back to Dashboard
            </Link>

            <div className="details-card">
                <h1>{caseData.title}</h1>

                <div className="details-grid">
                    <div>
                        <h3>Case ID</h3>
                        <p>{caseData.id}</p>
                    </div>

                    <div>
                        <h3>Status</h3>
                        <p>{caseData.status}</p>
                    </div>

                    <div>
                        <h3>Created At</h3>
                        <p>{caseData.createdAt}</p>
                    </div>
                </div>

                <div className="description-box">
                    <h2>Case Description</h2>
                    <p>{caseData.description}</p>
                </div>
            </div>

            {/* ── AI Person Search & Auto-Fill Section ── */}
            <div className="card">
                <h2>🤖 AI Person Search & Auto-Fill</h2>
                <p className="empty-text" style={{ marginBottom: "1rem" }}>
                    Search any person by name — AI will find their public profile info and automatically fill all fields below.
                </p>

                <div className="query-row">
                    <input
                        type="text"
                        placeholder="Enter full name (e.g. Elon Musk, Bill Gates...)"
                        value={enrichSearch}
                        onChange={(e) => {
                            setEnrichSearch(e.target.value);
                            setEnrichDone(false);
                        }}
                        onKeyDown={(e) => e.key === "Enter" && handleEnrichAndFill()}
                    />
                    <button onClick={handleEnrichAndFill} disabled={enriching}>
                        {enriching ? "Searching..." : "🔍 AI Search & Fill"}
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
                        <div style={{ width: "48px", height: "48px" }}>
                            <PhotoBox person={personForm} size="small" />
                        </div>
                        <p className="good-text" style={{ margin: 0 }}>
                            ✓ All fields filled for <strong>{personForm.fullName}</strong> — review below, then save to case.
                        </p>
                    </div>
                )}
            </div>

            {/* ── Quick Save Person Section ── */}
            <div className="card">
                <h2>📸 Quick Save Person</h2>
                <p className="empty-text" style={{ marginBottom: "1rem" }}>
                    Quickly save a person to this case.
                    {!isAdmin && <span style={{ color: "#f0ad4e" }}> <strong>🔒 Photos are locked for non-admin users.</strong></span>}
                    {isAdmin && <span style={{ color: "#28a745" }}> ✅ <strong>Admin mode: Photos visible.</strong></span>}
                </p>

                <SearchAndSaveSection caseId={id} onSaved={loadPersons} />
            </div>

            {/* ── PDF Import ── */}
            <div className="card">
                <h2>📄 Import Person From PDF</h2>

                <div className="pdf-upload-box">
                    <input type="file" accept="application/pdf" onChange={importPdf} />
                    <p>Upload LinkedIn PDF, CV, or authorized public profile PDF.</p>
                </div>
            </div>

            {/* ── Add Person Form ── */}
            <div className="card" id="person-form-section">
                <h2>✏️ Add Person Profile {enrichDone && <span style={{ color: "#28a745", fontSize: "14px" }}>(Auto-Filled)</span>}</h2>

                <form className="person-form" onSubmit={savePerson}>
                    <input
                        name="firstName"
                        placeholder="First name"
                        value={personForm.firstName}
                        onChange={handleChange}
                    />

                    <input
                        name="lastName"
                        placeholder="Last name"
                        value={personForm.lastName}
                        onChange={handleChange}
                    />

                    <input
                        name="fullName"
                        placeholder="Full name"
                        value={personForm.fullName}
                        onChange={handleChange}
                        required
                        style={enrichDone ? { borderColor: "#28a745" } : {}}
                    />

                    <input
                        name="jobTitle"
                        placeholder="Job title"
                        value={personForm.jobTitle}
                        onChange={handleChange}
                    />

                    <input
                        name="company"
                        placeholder="Company"
                        value={personForm.company}
                        onChange={handleChange}
                    />

                    <input
                        name="location"
                        placeholder="Location"
                        value={personForm.location}
                        onChange={handleChange}
                    />

                    <input
                        name="email"
                        placeholder="Email if public/authorized"
                        value={personForm.email}
                        onChange={handleChange}
                    />

                    <input
                        name="phoneNumber"
                        placeholder="Phone if public/authorized"
                        value={personForm.phoneNumber}
                        onChange={handleChange}
                    />

                    <input
                        name="profilePhotoUrl"
                        placeholder="Profile photo URL"
                        value={personForm.profilePhotoUrl}
                        onChange={handleChange}
                        disabled={!isAdmin}
                        style={!isAdmin ? { backgroundColor: "#f0f0f0", cursor: "not-allowed" } : {}}
                    />
                    {!isAdmin && <small style={{ color: "#888" }}>Photo URL editing is locked for non-admin users</small>}

                    <input
                        name="sourceUrl"
                        placeholder="Source URL"
                        value={personForm.sourceUrl}
                        onChange={handleChange}
                    />

                    <select
                        name="sourceType"
                        value={personForm.sourceType}
                        onChange={handleChange}
                    >
                        <option value="MANUAL">MANUAL</option>
                        <option value="WIKIPEDIA">WIKIPEDIA</option>
                        <option value="LINKEDIN">LINKEDIN</option>
                        <option value="GITHUB">GITHUB</option>
                        <option value="PDF">PDF</option>
                    </select>

                    <input
                        name="confidenceScore"
                        type="number"
                        step="0.1"
                        min="0"
                        max="1"
                        placeholder="Confidence"
                        value={personForm.confidenceScore}
                        onChange={handleChange}
                    />

                    <textarea
                        name="collectedText"
                        placeholder="Collected public text / summary"
                        value={personForm.collectedText}
                        onChange={handleChange}
                        rows="4"
                    />

                    <textarea
                        name="notes"
                        placeholder="Analyst notes"
                        value={personForm.notes}
                        onChange={handleChange}
                        rows="3"
                    />

                    <button type="submit">💾 Save Person to Database</button>
                </form>
            </div>

            {/* ── People Connected to Case ── */}
            <div className="card">
                <h2>People Connected to This Case ({persons.length})</h2>

                {persons.length === 0 ? (
                    <p className="empty">No person records saved yet.</p>
                ) : (
                    <div className="person-grid">
                        {persons.map((person) => (
                            <div className="person-card" key={person.id}>
                                <Link className="person-card-link" to={`/person/${person.id}`}>
                                    <PhotoBox person={person} size="large" />
                                    <div>
                                        <h3>{person.fullName}</h3>
                                        <p><strong>Job:</strong> {person.jobTitle || "Not provided"}</p>
                                        <p><strong>Company:</strong> {person.company || "Not provided"}</p>
                                        <p><strong>Location:</strong> {person.location || "Not provided"}</p>
                                        <p><strong>Source:</strong> {person.sourceType || "Not provided"}</p>
                                        <p><strong>Confidence:</strong> {person.confidenceScore}</p>
                                    </div>
                                </Link>
                                <button className="delete-btn" onClick={() => deletePerson(person.id)}>
                                    Delete Person
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export default CaseDetails;