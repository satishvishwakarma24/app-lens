      const $ = (id) => document.getElementById(id),
        API = "/api";
      function read(k, d) {
        try {
          return JSON.parse(localStorage.getItem(k)) ?? d;
        } catch {
          return d;
        }
      }
      function save(k, v) {
        try {
          localStorage.setItem(k, JSON.stringify(v));
        } catch {}
      }
      let history = read("lookup.history", []),
        pending = read("lookup.pending", []),
        visitor =
          read("lookup.visitor", null) ||
          crypto.randomUUID?.() ||
          Date.now() + "-" + Math.random();
      save("lookup.visitor", visitor);
      $("redirect").value = ["off", "appark", "sensor"].includes(
        read("lookup.redirect", "off"),
      )
        ? read("lookup.redirect", "off")
        : "off";
      const savedAdminLogin = read("lookup.adminLogin", null);
      if (savedAdminLogin && typeof savedAdminLogin === "object") {
        $("username").value = savedAdminLogin.username || "";
        $("password").value = savedAdminLogin.password || "";
        $("rememberLogin").checked = Boolean(
          savedAdminLogin.username && savedAdminLogin.password,
        );
      }
      function paintMode() {
        document
          .querySelectorAll("[data-mode]")
          .forEach((b) =>
            b.setAttribute(
              "aria-pressed",
              String(b.dataset.mode === $("redirect").value),
            ),
          );
      }
      paintMode();
      document.querySelectorAll("[data-mode]").forEach(
        (b) =>
          (b.onclick = () => {
            $("redirect").value = b.dataset.mode;
            save("lookup.redirect", b.dataset.mode);
            paintMode();
          }),
      );
      function detect(s) {
        const pkg = /^[A-Za-z][\w]*(?:\.[A-Za-z][\w]*)+$/,
          ios = /^\d{5,15}$/;
        let hits = [],
          ranges = [];
        const add = (at, id, platform) => {
          if (platform === "google-play" ? pkg.test(id) : ios.test(id))
            hits.push({ at, id, platform });
        };
        for (const m of s.matchAll(
          /(?:https?:\/\/|www\.)?\b(?:[\w-]+\.)+[a-z]{2,}(?:\/[^\s<>"'`]*|\?[^\s<>"'`]*)/gi,
        )) {
          ranges.push([m.index, m.index + m[0].length]);
          try {
            let u = new URL(/^https?:/i.test(m[0]) ? m[0] : "https://" + m[0]),
              h = u.hostname.toLowerCase().replace(/^www\./, ""),
              path = decodeURIComponent(u.pathname),
              id,
              platform;
            if (h === "play.google.com" && path === "/store/apps/details") {
              id = u.searchParams.get("id");
              platform = "google-play";
            } else if (["apps.apple.com", "itunes.apple.com"].includes(h)) {
              id = path.match(/\/id(\d+)/)?.[1];
              platform = "app-store";
            } else if (h === "appark.ai") {
              let x = path.match(
                /\/app-detail\/(google-play|app-store)\/([^/]+)/,
              );
              if (x) {
                platform = x[1];
                id = x[2];
              }
            } else if (h === "app.sensortower.com" || h === "sensortower.com") {
              id = path.match(/\/overview\/([^/]+)/)?.[1];
              platform = ios.test(id) ? "app-store" : "google-play";
            }
            if (id) add(m.index, id, platform);
          } catch {}
        }
        const outside = (m) =>
          !ranges.some(([a, b]) => m.index >= a && m.index < b);
        for (const m of s.matchAll(/\b(?:[A-Za-z][\w]*\.)+[A-Za-z][\w]*\b/g))
          if (
            outside(m) &&
            !/^www\./i.test(m[0]) &&
            !/\.(?:com|org|net|in|ai|html|io)$/i.test(m[0])
          )
            add(m.index, m[0], "google-play");
        for (const m of s.matchAll(/\b(?:id)?(\d{8,15})\b/gi))
          if (outside(m)) add(m.index, m[1], "app-store");
        return hits.sort((a, b) => a.at - b.at)[0] || null;
      }
      function links(a) {
        return {
          appark: `https://appark.ai/en/app-detail/${a.platform}/${encodeURIComponent(a.id)}/us`,
          sensor: `https://app.sensortower.com/overview/${encodeURIComponent(a.id)}?country=US`,
        };
      }
      let last = "",
        timer,
        syncing = false;
      async function sync() {
        if (syncing || !pending.length) return;
        syncing = true;
        try {
          while (pending.length) {
            let r = await fetch(API + "/search", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(pending[0]),
            });
            if (!r.ok) throw Error();
            pending.shift();
            save("lookup.pending", pending);
          }
        } catch {
        } finally {
          syncing = false;
        }
      }
      window.addEventListener("online", sync);
      setInterval(sync, 15000);
      const iconPaths = {
        trash: '<path d="M3 6h18M8 6V4h8v2M5 6l1 14h12l1-14M10 10v6m4-6v6"/>',
        edit: '<path d="m14 5 5 5M4 20l4-1L20 7a2 2 0 0 0-3-3L5 16l-1 4Z"/>',
        clear: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/>',
      };
      function icon(k) {
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[k]}</svg>`;
      }
      $("clear").innerHTML = icon("clear") + " Clear";
      function render() {
        let root = $("history");
        root.replaceChildren();
        $("clear").disabled = !history.length;
        root.classList.toggle("empty", !history.length);
        if (!history.length) {
          root.textContent = "No searches yet";
          return;
        }
        for (const a of history) {
          let el = document.createElement("div");
          el.className = "entry";
          let row = document.createElement("div");
          row.className = "row";
          let name = document.createElement("strong");
          name.textContent = a.id;
          row.append(name);
          let actions = document.createElement("div");
          actions.className = "entry-actions";
          for (const [k, label] of [
            ["appark", "AppArk"],
            ["sensor", "Sensor"],
          ]) {
            let b = document.createElement("button");
            b.textContent = label;
            b.onclick = () =>
              window.open(links(a)[k], "_blank", "noopener,noreferrer");
            actions.append(b);
          }
          let edit = document.createElement("button");
          edit.className = "action-icon";
          edit.innerHTML = icon("edit");
          edit.title = "Edit search";
          edit.setAttribute("aria-label", "Edit search");
          edit.onclick = () => {
            clearTimeout(timer);
            $("query").value = a.id;
            for (const k of ["appark", "sensor"]) {
              $(k).href = links(a)[k];
              $(k).setAttribute("aria-disabled", "false");
            }
            setStatus(
              "valid",
              "✓ " +
                (a.platform === "app-store" ? "iOS" : "Android") +
                " · " +
                a.id,
            );
            last = a.platform + ":" + a.id;
            $("query").focus();
            $("query").select();
          };
          let del = document.createElement("button");
          del.className = "action-icon danger";
          del.innerHTML = icon("trash");
          del.title = "Delete search";
          del.setAttribute("aria-label", "Delete search");
          del.onclick = () => {
            if (
              !confirm(
                "Are you sure you want to delete this search from your local history?",
              )
            )
              return;
            history = history.filter((x) => x.event !== a.event);
            save("lookup.history", history);
            render();
          };
          actions.append(edit, del);
          row.append(actions);
          el.append(row);
          let time = document.createElement("small");
          time.textContent =
            (a.platform === "app-store" ? "iOS" : "Android") +
            " · " +
            new Date(a.time).toLocaleString();
          el.append(time);
          root.append(el);
        }
      }
      function setStatus(state, message) {
        const el = $("status");
        el.className = state;
        el.textContent = message;
        $("query").setAttribute("aria-invalid", String(state === "invalid"));
      }
      function process(raw = $("query").value, submit = false) {
        let a = detect(raw);
        for (const k of ["appark", "sensor"]) {
          let el = $(k);
          el.setAttribute("aria-disabled", String(!a));
          if (a) el.href = links(a)[k];
          else el.removeAttribute("href");
        }
        setStatus(
          a ? "valid" : raw.trim() ? "invalid" : "",
          a
            ? "✓ " +
                (a.platform === "app-store" ? "iOS" : "Android") +
                " · " +
                a.id
            : raw.trim()
              ? "No valid app ID detected"
              : "",
        );
        if (!a) {
          last = "";
          return;
        }
        let key = a.platform + ":" + a.id;
        if (key !== last) {
          last = key;
          let event = {
            ...a,
            visitor,
            event: crypto.randomUUID?.() || Date.now() + "-" + Math.random(),
            time: new Date().toISOString(),
          };
          delete event.at;
          history = [event, ...history].slice(0, 200);
          pending.push(event);
          save("lookup.history", history);
          save("lookup.pending", pending);
          render();
          sync();
        }
        let mode = $("redirect").value;
        if (submit && mode !== "off") {
          location.assign(links(a)[mode]);
        }
      }
      function submitQuery() {
        clearTimeout(timer);
        process($("query").value, true);
      }
      $("enter").onclick = submitQuery;
      $("query").addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          submitQuery();
        }
      });
      $("reset").onclick = () => {
        clearTimeout(timer);
        $("query").value = "";
        process();
        $("query").focus();
      };
      $("paste").onclick = async () => {
        try {
          let t = await navigator.clipboard.readText();
          clearTimeout(timer);
          $("query").value = t.replace(/\s+/g, " ");
          process(t, true);
        } catch {
          $("query").focus();
          setStatus("warning", "Paste directly into the input");
        }
      };
      $("query").addEventListener("input", () => {
        clearTimeout(timer);
        setStatus("", "");
        for (const k of ["appark", "sensor"]) {
          $(k).setAttribute("aria-disabled", "true");
          $(k).removeAttribute("href");
        }
        if (!$("query").value.trim()) {
          process();
          return;
        }
        timer = setTimeout(() => process($("query").value, true), 1000);
      });
      document.addEventListener("paste", (e) => {
        if (!$("admin").hidden) return;
        let t = e.clipboardData?.getData("text");
        if (t) {
          e.preventDefault();
          clearTimeout(timer);
          $("query").value = t.replace(/\s+/g, " ");
          process(t, true);
        }
      });
      $("clear").onclick = () => {
        if (
          confirm(
            "Are you sure you want to delete all searches from your local history? This cannot be undone.",
          )
        ) {
          history = [];
          save("lookup.history", history);
          render();
        }
      };
      render();
      sync();
      let adminData = [];
      function formatAdminTime(value) {
        const date = new Date(value);
        return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " IST";
      }
      function renderAdminRows() {
        const needle = $("adminFilter").value.trim().toLowerCase();
        const platform = $("platformFilter").value;
        const today = new Date().toISOString().slice(0, 10);
        const rows = adminData.filter((a) =>
          (!needle || (a.id + " " + a.visitor).toLowerCase().includes(needle)) &&
          (platform === "all" || a.platform === platform) &&
          ($("dateFilter").value !== "today" || a.time.startsWith(today))
        );
        $("all").replaceChildren();
        for (const a of rows) {
          const row = document.createElement("div");
          row.className = "admin-table-row";
          const app = document.createElement("div");
          app.innerHTML = "<strong></strong><small>event " + String(a.event).slice(0, 18) + "</small>";
          app.firstElementChild.textContent = a.id;
          const platformCell = document.createElement("div");
          platformCell.innerHTML = '<span class="platform-pill">' + (a.platform === "app-store" ? "App Store" : "Google Play") + "</span>";
          const searched = document.createElement("div");
          searched.innerHTML = "<strong>" + formatAdminTime(a.time) + "</strong><small>" + new Date(a.time).toLocaleDateString() + " · " + a.time + "</small>";
          const visitor = document.createElement("div");
          visitor.textContent = a.visitor ? a.visitor.slice(0, 8) + "…" + a.visitor.slice(-4) : "—";
          const lookup = document.createElement("div");
          lookup.className = "entry-actions";
          for (const [kind, label] of [["appark", "AppArk ↗"], ["sensor", "Sensor Tower ↗"]]) {
            const link = document.createElement("a");
            link.textContent = label;
            link.href = links(a)[kind];
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            lookup.append(link);
          }
          row.append(app, platformCell, searched, visitor, lookup);
          $("all").append(row);
        }
        $("adminShowing").textContent = "Showing " + rows.length + " of " + adminData.length + " searches";
      }
      async function loadAdmin() {
        let r = await fetch(API + "/admin/history");
        if (!r.ok) {
          $("login").hidden = false;
          $("adminTools").hidden = true;
          return;
        }
        let data = await r.json();
        adminData = data;
        $("login").hidden = true;
        $("adminTools").hidden = false;
        $("totalSearches").textContent = data.length;
        const googleCount = data.filter((a) => a.platform === "google-play").length;
        $("topPlatform").textContent = googleCount >= data.length - googleCount ? "Google Play" : "App Store";
        $("platformShare").textContent = data.length ? Math.round(Math.max(googleCount, data.length - googleCount) / data.length * 100) + "% of searches" : "—";
        $("latestSearch").textContent = data[0] ? formatAdminTime(data[0].time) : "—";
        $("latestDate").textContent = data[0] ? new Date(data[0].time).toLocaleDateString() : "—";
        $("needsReview").textContent = data.filter((a) => !a.id || !a.platform).length;
        renderAdminRows();
      }
      if (location.pathname.replace(/\/$/, "") === "/admin") {
        $("lookup").hidden = true;
        $("admin").hidden = false;
        loadAdmin().catch(
          () => ($("adminStatus").textContent = "Server unavailable"),
        );
      }
      $("login").onsubmit = async (e) => {
        e.preventDefault();
        if ($("rememberLogin").checked) {
          save("lookup.adminLogin", {
            username: $("username").value,
            password: $("password").value,
          });
        } else {
          localStorage.removeItem("lookup.adminLogin");
        }
        try {
          let r = await fetch(API + "/admin/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              username: $("username").value,
              password: $("password").value,
            }),
          });
          $("password").value = "";
          if (!r.ok) {
            $("adminStatus").textContent = "Login failed. Try again later.";
            return;
          }
          await loadAdmin();
        } catch {
          $("adminStatus").textContent = "Server unavailable";
        }
      };
      $("refresh").onclick = () => loadAdmin().catch(() => {});
      ["adminFilter", "platformFilter", "dateFilter"].forEach((id) =>
        $(id).addEventListener(id === "adminFilter" ? "input" : "change", renderAdminRows),
      );
      $("exportCsv").onclick = () => {
        const header = ["app_id", "platform", "time", "visitor", "event"];
        const csv = [header, ...adminData.map((a) => header.map((key) => '"' + String(a[key] ?? "").replaceAll('"', '""') + '"'))]
          .map((row) => row.join(",")).join("\n");
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = "app-searches.csv";
        link.click();
        URL.revokeObjectURL(url);
      };
      $("logout").onclick = async () => {
        await fetch(API + "/admin/logout", { method: "POST" });
        location.reload();
      };
