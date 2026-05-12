function PersonDetails() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [person, setPerson] = useState(null);
    const [verifyResult, setVerifyResult] = useState(null);
    const [verifying, setVerifying] = useState(false);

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

    function shortHash(value) {
        if (!value) return "N/A";
        if (value.length <= 22) return value;
        return `${value.substring(0, 14)}...${value.substring(value.length - 10)}`;
    }

    if (!person) {
        return (
            <div className="page">
                <p className="empty-text">Loading person...</p>
            </div>
        );
    }

    return (
        <div className="page">
            <button className="back-btn" onClick={() => navigate(-1)}>
                ← Back
            </button>

            <section className="case-detail-card">
                <div className="person-detail-header">
                    <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "1rem" }}>
                        <img
                            src={person.profilePhotoUrl && person.profilePhotoUrl.startsWith("http")
                                ? person.profilePhotoUrl
                                : `https://ui-avatars.com/api/?name=${encodeURIComponent(person.fullName || "?")}&background=1a73e8&color=fff&size=96&bold=true&rounded=true`}
                            alt={person.fullName}
                            style={{ width: "80px", height: "80px", borderRadius: "50%", border: "3px solid #1a73e8" }}
                        />
                    </div>

                    <div>
                        <h1>{person.fullName}</h1>
                        <p className="subtitle-soft">
                            Secure OSINT person profile with encrypted storage and blockchain integrity validation.
                        </p>
                    </div>

                    <div
                        className={
                            person.blockchainVerified
                                ? "blockchain-status verified"
                                : "blockchain-status pending"
                        }
                    >
                        {person.blockchainVerified ? "Blockchain Verified" : "Not Verified"}
                    </div>
                </div>

                <div className="detail-grid">
                    <div className="detail-box">
                        <h3>Company</h3>
                        <p>{person.company || "N/A"}</p>
                    </div>

                    <div className="detail-box">
                        <h3>Job Title</h3>
                        <p>{person.jobTitle || "N/A"}</p>
                    </div>

                    <div className="detail-box">
                        <h3>Location</h3>
                        <p>{person.location || "N/A"}</p>
                    </div>
                </div>

                <div className="detail-description">
                    <h3>Contact</h3>
                    <p>Email: {person.email || "N/A"}</p>
                    <p>Phone: {person.phoneNumber || "N/A"}</p>
                    <p>Source: {person.sourceUrl || "N/A"}</p>
                </div>

                <div className="detail-description">
                    <h3>Collected Text</h3>
                    <p>{person.collectedText || "N/A"}</p>
                </div>

                <div className="detail-description">
                    <h3>Analyst Notes</h3>
                    <p>{person.notes || "N/A"}</p>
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
                            disabled={verifying}
                        >
                            {verifying ? "Verifying..." : "Verify Blockchain"}
                        </button>
                    </div>

                    <div className="blockchain-grid">
                        <div className="blockchain-box">
                            <h3>Status</h3>
                            <p className={person.blockchainVerified ? "good-text" : "warn-text"}>
                                {person.blockchainVerified ? "Integrity Verified" : "Pending Verification"}
                            </p>
                        </div>

                        <div className="blockchain-box">
                            <h3>Record Hash</h3>
                            <p title={person.blockchainHash || ""}>
                                {shortHash(person.blockchainHash)}
                            </p>
                        </div>

                        <div className="blockchain-box">
                            <h3>Transaction Hash</h3>
                            <p title={person.blockchainTxHash || ""}>
                                {shortHash(person.blockchainTxHash)}
                            </p>
                        </div>
                    </div>

                    {verifyResult && (
                        <div
                            className={
                                verifyResult.verified
                                    ? "verify-result success"
                                    : "verify-result failed"
                            }
                        >
                            <strong>
                                {verifyResult.verified ? "Verification Successful" : "Verification Failed"}
                            </strong>
                            <p>{verifyResult.message}</p>
                        </div>
                    )}
                </div>
            </section>
        </div>
    );
}