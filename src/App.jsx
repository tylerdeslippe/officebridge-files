import { useState, useEffect, useCallback, useRef } from "react";
import { signIn, signOut, restoreSession, fetchTable, insertRow, updateRow, deleteRow } from "./supabase.js";

const categories = [
  { id: "drawing", name: "Blueprints", icon: "📐", color: "#2563eb" },
  { id: "spec", name: "Specs & Manuals", icon: "📋", color: "#7c3aed" },
  { id: "submittal", name: "Submittals", icon: "📑", color: "#059669" },
  { id: "product_data", name: "Product Data", icon: "📦", color: "#d97706" },
  { id: "install_instruction", name: "Install Instructions", icon: "🔧", color: "#dc2626" },
];

function formatBytes(bytes) {
  if (!bytes) return "—";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1048576).toFixed(1) + " MB";
}

function fileIcon(title) {
  if (!title) return "📎";
  if (title.endsWith(".pdf")) return "📄";
  if (title.match(/\.(png|jpg|jpeg|gif)/i)) return "🖼️";
  if (title.match(/\.(dwg|dxf)/i)) return "📐";
  return "📎";
}

// ─── Login Screen ───────────────────────────────────────

function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true); setError(null);
    try {
      await signIn(email, password);
      onLogin();
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  return (
    <div style={{ minHeight: "100vh", background: "#0a0c10", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <form onSubmit={handleSubmit} style={{
        background: "#0d0f14", border: "1px solid #1e293b", borderRadius: 16, padding: 40,
        width: 380, display: "flex", flexDirection: "column", gap: 16,
      }}>
        <div style={{ textAlign: "center", marginBottom: 8 }}>
          <div style={{ fontSize: 32 }}>🏗️</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: "#e2e8f0", marginTop: 8, fontFamily: "'JetBrains Mono', monospace" }}>
            Office Bridge
          </div>
          <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>File Manager</div>
        </div>
        <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)}
          style={inputStyle} required />
        <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)}
          style={inputStyle} required />
        {error && <div style={{ color: "#f87171", fontSize: 12, textAlign: "center" }}>{error}</div>}
        <button type="submit" disabled={loading}
          style={{ ...btnStyle, opacity: loading ? 0.6 : 1 }}>
          {loading ? "Signing in..." : "Sign In"}
        </button>
      </form>
    </div>
  );
}

const inputStyle = {
  background: "#1e293b", border: "1px solid #334155", borderRadius: 8,
  padding: "10px 14px", color: "#e2e8f0", fontSize: 13, outline: "none",
  fontFamily: "'JetBrains Mono', monospace",
};
const btnStyle = {
  background: "#2563eb", color: "white", border: "none", padding: "10px 16px",
  borderRadius: 8, cursor: "pointer", fontSize: 13, fontWeight: 600,
  fontFamily: "'JetBrains Mono', monospace",
};

// ─── Main App ───────────────────────────────────────────

export default function App() {
  const [authed, setAuthed] = useState(false);
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const [uploadingIds, setUploadingIds] = useState(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [showSuperseded, setShowSuperseded] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (restoreSession()) setAuthed(true);
  }, []);

  useEffect(() => {
    if (authed) loadProjects();
  }, [authed]);

  useEffect(() => {
    if (selectedProject) loadDocuments();
  }, [selectedProject]);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 3000); };

  const loadProjects = async () => {
    try {
      const data = await fetchTable("projects", "order=name.asc");
      setProjects(data);
      if (data.length > 0 && !selectedProject) setSelectedProject(data[0]);
    } catch (err) { console.error("Load projects:", err); }
  };

  const loadDocuments = async () => {
    if (!selectedProject) return;
    setLoading(true);
    try {
      const data = await fetchTable("plan_documents", `project_id=eq.${selectedProject.id}&order=created_at.desc`);
      setDocuments(data);
    } catch (err) { console.error("Load docs:", err); }
    setLoading(false);
  };

  const projectDocs = documents;
  const categoryDocs = selectedCategory
    ? projectDocs.filter(d => d.doc_type === selectedCategory && (showSuperseded || d.is_current))
    : projectDocs.filter(d => showSuperseded || d.is_current);
  const filteredDocs = searchQuery
    ? categoryDocs.filter(d => d.title?.toLowerCase().includes(searchQuery.toLowerCase()))
    : categoryDocs;

  const categoryCounts = categories.map(c => ({
    ...c,
    count: projectDocs.filter(d => d.doc_type === c.id && d.is_current).length,
  }));

  const handleDrop = useCallback((e) => {
    e.preventDefault(); setDragOver(false);
    handleFiles(Array.from(e.dataTransfer.files));
  }, [selectedProject, selectedCategory]);

  const handleFiles = async (files) => {
    if (!selectedProject) return;
    const cat = selectedCategory || "spec";

    for (const file of files) {
      const id = crypto.randomUUID();
      const newDoc = {
        id, project_id: selectedProject.id,
        doc_type: cat, title: file.name, revision: "1",
        is_current: true, is_indexed: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      // Add to UI immediately
      setDocuments(prev => [{ ...newDoc, _uploading: true }, ...prev]);
      setUploadingIds(prev => new Set(prev).add(id));

      try {
        await insertRow("plan_documents", newDoc);
        showToast(`Uploaded ${file.name}`);
      } catch (err) {
        console.error("Upload failed:", err);
        showToast(`Failed: ${file.name}`);
      }

      setUploadingIds(prev => { const s = new Set(prev); s.delete(id); return s; });
      setDocuments(prev => prev.map(d => d.id === id ? { ...d, _uploading: false } : d));
    }
  };

  const deleteDoc = async (doc) => {
    setContextMenu(null);
    if (!confirm(`Delete "${doc.title}"?`)) return;
    try {
      await deleteRow("plan_documents", doc.id);
      setDocuments(prev => prev.filter(d => d.id !== doc.id));
      showToast("Deleted");
    } catch (err) { showToast("Delete failed"); }
  };

  const supersedeDoc = async (doc) => {
    setContextMenu(null);
    try {
      await updateRow("plan_documents", doc.id, { is_current: false });
      setDocuments(prev => prev.map(d => d.id === doc.id ? { ...d, is_current: false } : d));
      showToast("Marked superseded");
    } catch (err) { showToast("Failed"); }
  };

  const moveDoc = async (doc, newCategory) => {
    setContextMenu(null);
    try {
      await updateRow("plan_documents", doc.id, { doc_type: newCategory });
      setDocuments(prev => prev.map(d => d.id === doc.id ? { ...d, doc_type: newCategory } : d));
      showToast(`Moved to ${categories.find(c => c.id === newCategory)?.name}`);
    } catch (err) { showToast("Move failed"); }
  };

  if (!authed) return <LoginScreen onLogin={() => { setAuthed(true); }} />;

  return (
    <div style={{
      minHeight: "100vh", background: "#0a0c10", color: "#e2e8f0",
      fontFamily: "'JetBrains Mono', 'SF Mono', monospace", display: "flex",
    }} onClick={() => setContextMenu(null)}>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@300;400;500;600;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 6px; } ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #334155; border-radius: 3px; }
        .si { padding: 8px 16px; cursor: pointer; border-radius: 6px; transition: all 0.15s; display: flex; align-items: center; gap: 10px; font-size: 13px; }
        .si:hover { background: rgba(255,255,255,0.05); } .si.a { background: rgba(37,99,235,0.15); color: #60a5fa; }
        .cc { padding: 12px 16px; cursor: pointer; border-radius: 8px; border: 1px solid #1e293b; transition: all 0.15s; display: flex; align-items: center; gap: 12px; }
        .cc:hover { border-color: #334155; background: rgba(255,255,255,0.02); } .cc.a { border-color: #2563eb; background: rgba(37,99,235,0.08); }
        .dr { padding: 10px 16px; display: flex; align-items: center; gap: 12px; border-radius: 6px; transition: background 0.1s; position: relative; }
        .dr:hover { background: rgba(255,255,255,0.03); } .dr:hover .da { opacity: 1; }
        .da { opacity: 0; transition: opacity 0.15s; display: flex; gap: 4px; }
        .da button { background: none; border: none; color: #64748b; cursor: pointer; padding: 4px 6px; border-radius: 4px; font-size: 12px; }
        .da button:hover { color: #e2e8f0; background: rgba(255,255,255,0.1); }
        .da button.del:hover { color: #f87171; background: rgba(248,113,113,0.1); }
        .dz { border: 2px dashed #334155; border-radius: 12px; padding: 40px; text-align: center; transition: all 0.2s; }
        .dz.act { border-color: #2563eb; background: rgba(37,99,235,0.05); }
        .cm { position: fixed; background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 4px; z-index: 1000; min-width: 200px; box-shadow: 0 8px 32px rgba(0,0,0,0.5); }
        .ci { padding: 8px 12px; cursor: pointer; border-radius: 4px; font-size: 12px; display: flex; align-items: center; gap: 8px; transition: background 0.1s; }
        .ci:hover { background: rgba(255,255,255,0.05); } .ci.dg { color: #f87171; } .ci.dg:hover { background: rgba(248,113,113,0.1); }
        .cd { height: 1px; background: #334155; margin: 4px 0; }
        .bdg { font-size: 10px; padding: 2px 6px; border-radius: 4px; font-weight: 600; }
        .sp { display: inline-block; width: 14px; height: 14px; border: 2px solid #334155; border-top-color: #2563eb; border-radius: 50%; animation: spin 0.8s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
        .fi { animation: fadeIn 0.2s ease-out; }
        .toast { position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); background: #1e293b; border: 1px solid #334155; color: #e2e8f0; padding: 10px 20px; border-radius: 8px; font-size: 12px; z-index: 2000; animation: fadeIn 0.2s; }
      `}</style>

      {/* Sidebar */}
      <div style={{ width: 260, borderRight: "1px solid #1e293b", padding: "16px 12px", display: "flex", flexDirection: "column", gap: 4, flexShrink: 0, background: "#0d0f14" }}>
        <div style={{ padding: "8px 16px 2px", fontSize: 11, color: "#64748b", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" }}>Office Bridge</div>
        <div style={{ padding: "0 16px 12px", fontSize: 10, color: "#475569" }}>File Manager</div>
        <div style={{ padding: "8px 16px", fontSize: 10, color: "#64748b", fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", marginTop: 8 }}>Projects</div>
        {projects.map(p => (
          <div key={p.id} className={`si ${selectedProject?.id === p.id ? "a" : ""}`}
            onClick={() => { setSelectedProject(p); setSelectedCategory(null); }}>
            <span style={{ fontSize: 16 }}>🏗️</span>
            <div>
              <div style={{ fontWeight: 500, fontSize: 12 }}>{p.name}</div>
              <div style={{ fontSize: 10, color: "#64748b" }}>{p.number || ""}</div>
            </div>
          </div>
        ))}
        <div style={{ flex: 1 }} />
        <div className="si" onClick={() => { signOut(); setAuthed(false); }} style={{ color: "#64748b" }}>
          <span>🚪</span> <span style={{ fontSize: 12 }}>Sign Out</span>
        </div>
      </div>

      {/* Main */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {/* Header */}
        <div style={{ padding: "16px 24px", borderBottom: "1px solid #1e293b", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: 20 }}>🏗️</span>
            <div>
              <div style={{ fontSize: 16, fontWeight: 600 }}>{selectedProject?.name || "Select a Project"}</div>
              <div style={{ fontSize: 11, color: "#64748b" }}>
                {projectDocs.filter(d => d.is_current).length} documents
                {selectedCategory && ` › ${categories.find(c => c.id === selectedCategory)?.name}`}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="text" placeholder="Search files..." value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)} style={{ ...inputStyle, width: 200 }} />
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#64748b", cursor: "pointer" }}>
              <input type="checkbox" checked={showSuperseded} onChange={e => setShowSuperseded(e.target.checked)} style={{ accentColor: "#2563eb" }} />
              Old revisions
            </label>
            <button style={btnStyle} onClick={() => fileInputRef.current?.click()}>+ Upload Files</button>
            <input ref={fileInputRef} type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.dwg,.dxf"
              style={{ display: "none" }} onChange={e => { handleFiles(Array.from(e.target.files)); e.target.value = ""; }} />
          </div>
        </div>

        {/* Categories */}
        <div style={{ padding: "16px 24px 8px", display: "flex", gap: 8, flexWrap: "wrap" }}>
          <div className={`cc ${!selectedCategory ? "a" : ""}`} onClick={() => setSelectedCategory(null)} style={{ minWidth: 100 }}>
            <span style={{ fontSize: 18 }}>📁</span>
            <div><div style={{ fontSize: 12, fontWeight: 500 }}>All Files</div><div style={{ fontSize: 10, color: "#64748b" }}>{projectDocs.filter(d => d.is_current).length}</div></div>
          </div>
          {categoryCounts.map(c => (
            <div key={c.id} className={`cc ${selectedCategory === c.id ? "a" : ""}`}
              onClick={() => setSelectedCategory(c.id)} style={{ minWidth: 130 }}>
              <span style={{ fontSize: 18 }}>{c.icon}</span>
              <div><div style={{ fontSize: 12, fontWeight: 500 }}>{c.name}</div><div style={{ fontSize: 10, color: "#64748b" }}>{c.count} files</div></div>
            </div>
          ))}
        </div>

        {/* File list */}
        <div style={{ flex: 1, overflow: "auto", padding: "8px 24px 24px" }}
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)} onDrop={handleDrop}>

          {loading ? (
            <div style={{ textAlign: "center", padding: 60 }}><span className="sp" style={{ width: 24, height: 24 }} /></div>
          ) : filteredDocs.length === 0 ? (
            <div className={`dz ${dragOver ? "act" : ""}`} style={{ marginTop: 24 }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>📂</div>
              <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 4 }}>
                {searchQuery ? "No files match" : "Drop files here to upload"}
              </div>
              <div style={{ fontSize: 11, color: "#64748b" }}>or click "Upload Files"</div>
            </div>
          ) : (
            <>
              {dragOver && <div className="dz act" style={{ marginBottom: 12 }}><div style={{ fontSize: 14 }}>Drop to upload</div></div>}
              <div style={{ display: "flex", padding: "8px 16px", fontSize: 10, color: "#475569", fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", borderBottom: "1px solid #1e293b" }}>
                <div style={{ flex: 1 }}>Name</div>
                <div style={{ width: 120 }}>Category</div>
                <div style={{ width: 50 }}>Rev</div>
                <div style={{ width: 100 }}>Date</div>
                <div style={{ width: 60 }} />
              </div>
              {filteredDocs.map(doc => (
                <div key={doc.id} className="dr fi"
                  onContextMenu={e => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, doc }); }}>
                  <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 10 }}>
                    {doc._uploading || uploadingIds.has(doc.id) ? <span className="sp" /> : <span style={{ fontSize: 16 }}>{fileIcon(doc.title)}</span>}
                    <span style={{ fontSize: 12, opacity: doc.is_current ? 1 : 0.4, textDecoration: doc.is_current ? "none" : "line-through" }}>
                      {doc.title}
                    </span>
                    {!doc.is_current && <span className="bdg" style={{ background: "rgba(251,146,60,0.15)", color: "#fb923c" }}>OLD</span>}
                    {(doc._uploading || uploadingIds.has(doc.id)) && <span className="bdg" style={{ background: "rgba(37,99,235,0.15)", color: "#60a5fa" }}>Uploading...</span>}
                  </div>
                  <div style={{ width: 120, fontSize: 11, color: "#64748b" }}>{categories.find(c => c.id === doc.doc_type)?.name || doc.doc_type}</div>
                  <div style={{ width: 50, fontSize: 11, color: "#64748b" }}>v{doc.revision || "1"}</div>
                  <div style={{ width: 100, fontSize: 11, color: "#64748b" }}>{doc.created_at?.split("T")[0]}</div>
                  <div style={{ width: 60 }} className="da">
                    <button onClick={e => { e.stopPropagation(); setContextMenu({ x: e.clientX, y: e.clientY, doc }); }}>⋯</button>
                    <button className="del" onClick={() => deleteDoc(doc)}>✕</button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Context menu */}
      {contextMenu && (
        <div className="cm" style={{ left: contextMenu.x, top: contextMenu.y }} onClick={e => e.stopPropagation()}>
          {contextMenu.doc.file_url && (
            <a href={contextMenu.doc.file_url} target="_blank" rel="noopener" className="ci" style={{ color: "#e2e8f0", textDecoration: "none" }}>
              📄 Open Document
            </a>
          )}
          <div className="ci" onClick={() => { fileInputRef.current?.click(); setContextMenu(null); }}>📤 Upload New Revision</div>
          <div className="cd" />
          <div style={{ padding: "4px 12px", fontSize: 10, color: "#475569", fontWeight: 600 }}>Move to:</div>
          {categories.filter(c => c.id !== contextMenu.doc.doc_type).map(c => (
            <div key={c.id} className="ci" onClick={() => moveDoc(contextMenu.doc, c.id)}>{c.icon} {c.name}</div>
          ))}
          <div className="cd" />
          {contextMenu.doc.is_current && (
            <div className="ci" onClick={() => supersedeDoc(contextMenu.doc)}>⚠️ Mark Superseded</div>
          )}
          <div className="ci dg" onClick={() => deleteDoc(contextMenu.doc)}>🗑️ Delete</div>
        </div>
      )}

      {/* Toast */}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
