(() => {
  const formats = {
    "6 well": ["6-well plate", 2, 3],
    "12 well": ["12-well plate", 3, 4],
    "24 well": ["24-well plate", 4, 6],
    "48 well": ["48-well plate", 6, 8],
    "96 well": ["96-well plate", 8, 12],
    "2 chamber": ["2-chamber slide", 1, 2],
    "4 chamber": ["4-chamber slide", 2, 2],
    "8 chamber": ["8-chamber slide", 2, 4],
    custom: ["Slide / custom"],
  };
  const colors = {
    none: ["No color"],
    blue: ["Blue", "#3982db"],
    green: ["Green", "#29a77c"],
    yellow: ["Yellow", "#d3a320"],
    orange: ["Orange", "#df7e29"],
    red: ["Red", "#d65460"],
    purple: ["Purple", "#9663d1"],
  };
  const get = (id) => document.getElementById(`planning${id}`);
  const planSelect = get("PlanSelect");
  const format = get("Format");
  const map = get("Map");
  const preset = get("Preset");
  const wellForm = get("WellForm");
  const labelForm = get("LabelForm");
  const status = get("Status");
  const fields = ["sample", "condition", "notes", "color"];
  const selection = new Set();
  const changes = new Set();
  const labelChanges = new Map();
  let owner;
  let plans;
  let plan;
  let editingLabel;
  let anchor;
  let report;
  const t = (value) => window.translateAppText?.(value) ?? value;

  function newPlan() {
    return {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2),
      name: "Untitled plan", format: "96 well", mode: "fixed",
      rows: 1, columns: 1, wells: {}, labels: [],
    };
  }

  function option(select, value, text) {
    const item = document.createElement("option");
    item.value = value;
    item.textContent = text;
    select.append(item);
  }

  function storageKey() {
    return `thatcellapp.experimental-planning.v1.${owner || "guest"}`;
  }

  function save() {
    try {
      localStorage.setItem(storageKey(), JSON.stringify({ plans, active: plan.id }));
      status.textContent = "Plan saved in this browser.";
    } catch {
      status.textContent = "Browser storage is unavailable. Changes may be lost when you leave.";
    }
  }

  function setOwner(id) {
    if (owner === id) return;
    owner = id;
    let saved;
    let readFailed = false;
    try {
      saved = JSON.parse(localStorage.getItem(storageKey()));
    } catch {
      readFailed = true;
    }
    plans = saved?.plans?.length ? saved.plans : [newPlan()];
    plan = plans.find((item) => item.id === saved?.active) || plans[0];
    renderPlan();
    status.textContent = readFailed ? "The saved plans could not be loaded." : "";
  }

  function dimensions() {
    const [, rows, columns] = formats[plan.format];
    return [rows ?? plan.rows, columns ?? plan.columns];
  }

  function position(row, column) {
    return `${String.fromCharCode(65 + row)}${column + 1}`;
  }

  function positions() {
    const [rows, columns] = dimensions();
    return Array.from({ length: rows }, (_, row) =>
      Array.from({ length: columns }, (_, column) => position(row, column)));
  }

  function button(text, action, className = "") {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = text;
    element.className = className;
    element.addEventListener("click", action);
    return element;
  }

  function hasDraft() {
    return changes.size > 0 || labelChanges.size > 0;
  }

  function keepWellDraft() {
    if (!hasDraft()) return false;
    status.textContent = t("Apply or discard your well edits first.");
    return true;
  }

  function toggleGroup(group) {
    if (keepWellDraft()) return;
    const remove = group.every((id) => selection.has(id));
    group.forEach((id) => remove ? selection.delete(id) : selection.add(id));
    updateSelection();
  }

  function selectWell(event, grid, row, column) {
    if (keepWellDraft()) return;
    if (event.shiftKey && anchor) {
      const [fromRow, fromColumn] = anchor;
      for (let r = Math.min(row, fromRow); r <= Math.max(row, fromRow); r++) {
        for (let c = Math.min(column, fromColumn); c <= Math.max(column, fromColumn); c++) {
          selection.add(grid[r][c]);
        }
      }
      updateSelection();
      return;
    }
    anchor = [row, column];
    toggleGroup([grid[row][column]]);
  }

  function labelsFor(well) {
    return plan.labels.filter((label) => well?.labels.includes(label.id));
  }

  function conditionGroups(ids) {
    const groups = new Map();
    ids.forEach((id) => {
      const well = plan.wells[id];
      if (!well || (!well.condition && well.color === "none")) return;
      const key = JSON.stringify([well.condition, well.color]);
      if (!groups.has(key)) groups.set(key, { condition: well.condition, color: well.color, ids: [] });
      groups.get(key).ids.push(id);
    });
    return [...groups.values()];
  }

  function renderLegend(ids) {
    const list = get("Legend");
    list.replaceChildren();
    conditionGroups(ids).forEach(({ condition, color, ids: group }) => {
      const chip = button(`${condition || t(colors[color][0])} · ${group.length}`, () => {
        anchor = null;
        toggleGroup(group);
      });
      chip.title = group.join(", ");
      chip.style.setProperty("--well-color", colors[color]?.[1] ?? "var(--line)");
      const item = document.createElement("li");
      item.append(chip);
      list.append(item);
    });
  }

  function updateSelection() {
    map.querySelectorAll("[data-well]").forEach((well) => {
      well.setAttribute("aria-pressed", String(selection.has(well.dataset.well)));
    });
    renderWellEditor();
  }

  function renderMap() {
    const grid = positions();
    const head = document.createElement("thead");
    const heading = head.insertRow();
    heading.append(document.createElement("td"));
    grid[0].forEach((_, column) => {
      const cell = document.createElement("th");
      cell.scope = "col";
      cell.append(button(String(column + 1), () => { anchor = null; toggleGroup(grid.map((row) => row[column])); }));
      heading.append(cell);
    });
    const body = document.createElement("tbody");
    grid.forEach((row, index) => {
      const tr = body.insertRow();
      const cell = document.createElement("th");
      cell.scope = "row";
      cell.append(button(String.fromCharCode(65 + index), () => { anchor = null; toggleGroup(row); }));
      tr.append(cell);
      row.forEach((id, column) => {
        const well = plan.wells[id];
        const labels = labelsFor(well);
        const details = [well?.sample, well?.condition, ...labels.map((label) => label.fluorophore)].filter(Boolean);
        const tile = button(id, (event) => selectWell(event, grid, index, column), "planning-well");
        tile.dataset.well = id;
        tile.setAttribute("aria-pressed", String(selection.has(id)));
        tile.setAttribute("aria-label", [id, ...details, well?.notes].filter(Boolean).join(", "));
        tile.title = [id, well?.sample, well?.condition,
          ...labels.map((label) => `${label.target} · ${label.fluorophore}`), well?.notes].filter(Boolean).join("\n");
        const color = colors[well?.color]?.[1];
        if (color) {
          tile.classList.add("planning-colored");
          tile.style.setProperty("--well-color", color);
        }
        [[well?.sample, well?.condition].filter(Boolean).join(" · "),
          labels.map((label) => label.fluorophore).join(", "), well?.notes]
          .filter(Boolean).forEach((value) => {
            const detail = document.createElement("span");
            detail.className = "planning-detail";
            detail.textContent = value;
            tile.append(detail);
          });
        tr.insertCell().append(tile);
      });
    });
    map.replaceChildren(head, body);
    const ids = grid.flat();
    renderLegend(ids);
    const mapped = ids.filter((id) => plan.wells[id]).length;
    const hidden = Object.keys(plan.wells).length - mapped;
    get("Summary").textContent = `${mapped}/${ids.length} ${t("positions mapped")}`
      + (hidden ? ` · ${hidden} ${t("saved outside this format")}` : "");
  }

  function renderWellEditor() {
    changes.clear();
    labelChanges.clear();
    get("DiscardWellEdits").hidden = true;
    get("WellFields").disabled = !selection.size;
    get("Selection").textContent = selection.size
      ? `${selection.size} ${t("selected")} · ${[...selection].slice(0, 8).join(", ")}${selection.size > 8 ? ", …" : ""}`
      : "Select wells on the map.";
    const records = [...selection].map((id) => plan.wells[id]);
    fields.forEach((name) => {
      const field = wellForm.elements[name];
      const fallback = name === "color" ? "none" : "";
      const values = new Set(records.map((record) => record?.[name] ?? fallback));
      const mixed = values.size > 1;
      field.value = mixed ? "" : (values.values().next().value ?? fallback);
      if (name !== "color") field.placeholder = mixed ? "Mixed values" : "";
      else field.options[0].hidden = !mixed;
    });
    const controls = get("WellLabels");
    controls.replaceChildren();
    plan.labels.forEach((label) => {
      const wrapper = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      const assigned = records.filter((well) => well?.labels.includes(label.id)).length;
      checkbox.checked = assigned > 0 && assigned === records.length;
      checkbox.indeterminate = assigned > 0 && assigned < records.length;
      checkbox.addEventListener("change", () => {
        labelChanges.set(label.id, checkbox.checked);
        get("DiscardWellEdits").hidden = false;
      });
      wrapper.append(checkbox, `${label.target} · ${label.fluorophore}`);
      controls.append(wrapper);
    });
    if (!plan.labels.length) controls.textContent = "Add pairs in the fluorescence panel.";
  }

  function resetLabelForm() {
    editingLabel = null;
    labelForm.reset();
    labelForm.querySelector('[type="submit"]').textContent = "Add label";
    get("CancelLabel").hidden = true;
  }

  function renderLabels() {
    const list = get("Panel");
    list.replaceChildren();
    plan.labels.forEach((label) => {
      const item = document.createElement("li");
      const title = document.createElement("span");
      title.textContent = `${label.target} · ${label.fluorophore}`;
      item.append(title, button("Edit", () => {
        editingLabel = label.id;
        labelForm.elements.target.value = label.target;
        labelForm.elements.fluorophore.value = label.fluorophore;
        labelForm.querySelector('[type="submit"]').textContent = "Save label";
        get("CancelLabel").hidden = false;
        labelForm.elements.target.focus();
      }, "secondary-button"), button("Remove", () => {
        if (keepWellDraft()) return;
        if (Object.values(plan.wells).some((well) => well.labels.includes(label.id))) {
          status.textContent = "Unassign this label from its wells before removing it.";
          return;
        }
        plan.labels = plan.labels.filter((entry) => entry.id !== label.id);
        if (editingLabel === label.id) resetLabelForm();
        renderLabels();
        renderWellEditor();
        save();
      }, "secondary-button"));
      list.append(item);
    });
  }

  function renderPlanOptions() {
    planSelect.replaceChildren();
    plans.forEach((item) => option(planSelect, item.id, item.name));
    planSelect.value = plan.id;
  }

  function renderLayout() {
    get("Custom").hidden = plan.format !== "custom";
    preset.value = "";
    [...preset.options].slice(2).forEach((item) => { item.disabled = plan.format !== "96 well"; });
    anchor = null;
    selection.clear();
    renderMap();
    renderWellEditor();
  }

  function renderPlan() {
    if (get("Report").open) get("Report").close();
    renderPlanOptions();
    get("Name").value = plan.name;
    format.value = plan.format;
    get("Mode").value = plan.mode;
    get("Rows").value = plan.rows;
    get("Columns").value = plan.columns;
    resetLabelForm();
    renderLabels();
    renderLayout();
  }

  Object.entries(formats).forEach(([id, [label]]) => option(format, id, label));
  option(wellForm.elements.color, "", "Mixed values");
  Object.entries(colors).forEach(([id, [label]]) => option(wellForm.elements.color, id, label));

  planSelect.addEventListener("change", () => {
    if (keepWellDraft()) { planSelect.value = plan.id; return; }
    plan = plans.find((item) => item.id === planSelect.value);
    renderPlan();
    save();
  });
  get("New").addEventListener("click", () => {
    if (keepWellDraft()) return;
    plan = newPlan();
    plans.push(plan);
    renderPlan();
    save();
    get("Name").select();
  });
  get("Name").addEventListener("change", (event) => {
    plan.name = event.target.value.trim() || "Untitled plan";
    event.target.value = plan.name;
    renderPlanOptions();
    save();
  });
  get("Mode").addEventListener("change", (event) => {
    plan.mode = event.target.value;
    save();
  });
  format.addEventListener("change", () => {
    if (keepWellDraft()) { format.value = plan.format; return; }
    plan.format = format.value;
    renderLayout();
    save();
  });
  for (const key of ["rows", "columns"]) {
    get(key === "rows" ? "Rows" : "Columns").addEventListener("change", (event) => {
      if (keepWellDraft()) { event.target.value = plan[key]; return; }
      if (!event.target.checkValidity()) {
        event.target.reportValidity();
        event.target.value = plan[key];
        return;
      }
      plan[key] = event.target.valueAsNumber;
      renderLayout();
      save();
    });
  }
  preset.addEventListener("change", () => {
    if (!preset.value) return;
    if (keepWellDraft()) { preset.value = ""; return; }
    const grid = positions();
    const ids = preset.value === "all" ? grid.flat() :
      preset.value === "60" ? grid.slice(1, 7).flatMap((row) => row.slice(1, 11)) :
        grid.slice(2, 6).flatMap((row) => row.slice(2, 10));
    anchor = null;
    selection.clear();
    ids.forEach((id) => selection.add(id));
    preset.value = "";
    updateSelection();
  });
  get("Deselect").addEventListener("click", () => {
    if (keepWellDraft()) return;
    anchor = null;
    selection.clear();
    updateSelection();
  });

  wellForm.addEventListener("input", (event) => {
    if (fields.includes(event.target.name)) {
      changes.add(event.target.name);
      get("DiscardWellEdits").hidden = false;
    }
  });
  get("DiscardWellEdits").addEventListener("click", () => {
    renderWellEditor();
    status.textContent = t("Unapplied well edits discarded.");
  });
  wellForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!selection.size || (!changes.size && !labelChanges.size)) return;
    selection.forEach((id) => {
      const well = { sample: "", condition: "", notes: "", color: "none", labels: [], ...plan.wells[id] };
      changes.forEach((name) => { well[name] = wellForm.elements[name].value.trim(); });
      const labels = new Set(well.labels);
      labelChanges.forEach((checked, labelId) => checked ? labels.add(labelId) : labels.delete(labelId));
      well.labels = [...labels];
      if (well.sample || well.condition || well.notes || well.labels.length || well.color !== "none") {
        plan.wells[id] = well;
      } else {
        delete plan.wells[id];
      }
    });
    renderMap();
    renderWellEditor();
    save();
  });
  labelForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (keepWellDraft()) return;
    const target = labelForm.elements.target.value.trim();
    const fluorophore = labelForm.elements.fluorophore.value.trim();
    if (!target || !fluorophore) return;
    if (plan.labels.some((label) => label.id !== editingLabel
      && label.target.toLowerCase() === target.toLowerCase()
      && label.fluorophore.toLowerCase() === fluorophore.toLowerCase())) {
      status.textContent = "This target and fluorophore pair already exists.";
      return;
    }
    if (editingLabel) {
      Object.assign(plan.labels.find((label) => label.id === editingLabel), { target, fluorophore });
    } else {
      plan.labels.push({ target, fluorophore, id: Date.now().toString(36) + Math.random().toString(36).slice(2) });
    }
    resetLabelForm();
    renderLabels();
    renderMap();
    renderWellEditor();
    save();
  });
  function reportData() {
    const grid = positions();
    const ids = grid.flat();
    const mapped = ids.filter((id) => plan.wells[id]);
    const [rowCount, columnCount] = dimensions();
    const vessel = plan.format === "custom" ? `${t("Slide / custom")} (${rowCount} × ${columnCount})` : t(formats[plan.format][0]);
    const date = new Intl.DateTimeFormat(window.getAppLocale?.(), { dateStyle: "medium" }).format(new Date());
    return {
      name: plan.name === "Untitled plan" ? t(plan.name) : plan.name,
      subtitle: [vessel, t(plan.mode === "live" ? "Live" : "Fixed"), date, `${mapped.length}/${ids.length} ${t("positions mapped")}`].join(" · "),
      omitted: Object.keys(plan.wells).length - mapped.length,
      grid,
      groups: conditionGroups(ids),
      headers: ["Well", "Sample ID", "Condition", "Well color", "Targets and fluorophores", "Notes"].map(t),
      rows: mapped.map((id) => {
        const well = plan.wells[id];
        return [id, well.sample, well.condition, t(colors[well.color]?.[0] ?? "No color"),
          labelsFor(well).map(({ target, fluorophore }) => `${target} · ${fluorophore}`).join("; "), well.notes];
      }),
    };
  }

  function drawFigure(data) {
    const columns = data.grid[0].length;
    const cellWidth = Math.min(178, Math.floor(960 / columns));
    const cellHeight = 58;
    const width = Math.max(620, columns * cellWidth + 90);
    const legendColumns = Math.max(2, Math.floor(width / 215));
    const legendRows = Math.ceil(data.groups.length / legendColumns);
    const height = 155 + data.grid.length * cellHeight + legendRows * 24;
    const canvas = document.createElement("canvas");
    canvas.width = width * 2;
    canvas.height = height * 2;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", t("Plate map"));
    const ctx = canvas.getContext("2d");
    ctx.scale(2, 2);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);

    function write(value, x, y, maxWidth, font, ink = "#17251f") {
      ctx.font = font;
      ctx.fillStyle = ink;
      const text = String(value ?? "").replace(/\s+/g, " ");
      let clipped = text;
      if (ctx.measureText(clipped).width > maxWidth) {
        const chars = Array.from(text);
        while (chars.length && ctx.measureText(chars.join("") + "…").width > maxWidth) chars.pop();
        clipped = chars.join("") + "…";
      }
      ctx.fillText(clipped, x, y);
    }

    write(data.name, 28, 40, width - 56, "bold 24px system-ui");
    write(data.subtitle, 28, 65, width - 56, "13px system-ui", "#46574f");
    const startX = (width - columns * cellWidth) / 2;
    data.grid[0].forEach((_, column) => write(column + 1, startX + column * cellWidth + 10, 95, 30, "bold 12px system-ui"));
    data.grid.forEach((row, index) => {
      const y = 104 + index * cellHeight;
      write(String.fromCharCode(65 + index), startX - 21, y + 28, 20, "bold 12px system-ui");
      row.forEach((id, column) => {
        const x = startX + column * cellWidth;
        const well = plan.wells[id];
        const color = colors[well?.color]?.[1];
        ctx.fillStyle = color ? `${color}30` : "#f4f7f6";
        ctx.fillRect(x, y, cellWidth - 5, cellHeight - 5);
        ctx.strokeStyle = "#ced8d3";
        ctx.strokeRect(x, y, cellWidth - 5, cellHeight - 5);
        if (color) {
          ctx.fillStyle = color;
          ctx.fillRect(x, y, 4, cellHeight - 5);
        }
        write(id, x + 9, y + 15, cellWidth - 16, "bold 11px system-ui");
        write(well?.sample || well?.condition, x + 9, y + 30, cellWidth - 17, "12px system-ui");
        write(well?.sample && well.condition ? well.condition :
          labelsFor(well).map((label) => label.fluorophore).join(", "), x + 9, y + 44, cellWidth - 17, "10px system-ui");
      });
    });
    const legendWidth = (width - 56) / legendColumns;
    data.groups.forEach(({ condition, color, ids }, index) => {
      const x = 28 + (index % legendColumns) * legendWidth;
      const y = 125 + data.grid.length * cellHeight + Math.floor(index / legendColumns) * 24;
      ctx.fillStyle = colors[color]?.[1] ?? "#cbd5d0";
      ctx.fillRect(x, y - 10, 10, 10);
      write(`${condition || t(colors[color][0])} (${ids.length})`, x + 16, y, legendWidth - 24, "12px system-ui");
    });
    return canvas;
  }

  function textElement(tag, value) {
    const element = document.createElement(tag);
    element.textContent = value;
    return element;
  }

  function renderReport() {
    const data = reportData();
    const figure = drawFigure(data);
    const table = document.createElement("table");
    table.className = "planning-report-table";
    const head = table.createTHead().insertRow();
    data.headers.forEach((name) => {
      const cell = textElement("th", name);
      cell.scope = "col";
      head.append(cell);
    });
    const body = table.createTBody();
    data.rows.forEach((row) => {
      const tr = body.insertRow();
      row.forEach((value) => { tr.insertCell().textContent = value; });
    });
    const content = get("ReportContent");
    content.replaceChildren(figure, textElement("h3", t("Well assignments")));
    if (data.rows.length) content.append(table);
    else content.append(textElement("p", t("No wells have been mapped.")));
    if (data.omitted) content.append(textElement("p", `${data.omitted} ${t("saved outside this format")}`));
    report = { data, table, figure };
    get("CopyTable").disabled = !data.rows.length;
    get("DownloadTable").disabled = !data.rows.length;
    get("ExportStatus").textContent = "";
  }

  function download(blob, extension, reportName = report.data.name) {
    if (!blob) return;
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    const filename = reportName.replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^-+|-+$/g, "") || "plate-map";
    link.href = url;
    link.download = `${filename}.${extension}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportRows() {
    return [report.data.headers, ...report.data.rows];
  }

  // Keep text literal when exporting to spreadsheet-aware applications.
  const spreadsheetValue = (value) => /^[\s]*[=+@-]/.test(value) ? "'" + value : value;

  get("OpenReport").addEventListener("click", () => {
    if (keepWellDraft()) return;
    renderReport();
    get("Report").showModal();
  });
  get("DownloadTable").addEventListener("click", () => {
    const csv = exportRows().map((row) => row.map((value) => {
      const safe = spreadsheetValue(value);
      return '"' + safe.replaceAll('"', '""') + '"';
    }).join(",")).join("\r\n");
    download(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }), "csv");
  });
  get("CopyTable").addEventListener("click", async () => {
    const plain = exportRows().map((row) => row.map((value) =>
      spreadsheetValue(value.replace(/[\t\r\n]+/g, " "))).join("\t")).join("\n");
    const clipboardTable = report.table.cloneNode(true);
    clipboardTable.querySelectorAll("td").forEach((cell) => {
      cell.textContent = spreadsheetValue(cell.textContent);
    });
    try {
      if (!window.ClipboardItem) throw Error("Rich clipboard unavailable");
      await navigator.clipboard.write([new ClipboardItem({
        "text/html": new Blob([clipboardTable.outerHTML], { type: "text/html" }),
        "text/plain": new Blob([plain], { type: "text/plain" }),
      })]);
      get("ExportStatus").textContent = t("Table copied.");
    } catch {
      try {
        await navigator.clipboard.writeText(plain);
        get("ExportStatus").textContent = t("Table copied as tab-separated text.");
      } catch {
        get("ExportStatus").textContent = t("Clipboard blocked. Use Download CSV.");
      }
    }
  });
  get("DownloadFigure").addEventListener("click", () => {
    const { figure, data } = report;
    figure.toBlob((blob) => download(blob, "png", data.name), "image/png");
  });
  get("PrintReport").addEventListener("click", () => {
    const printable = document.createElement("article");
    printable.id = "planningPrintPage";
    printable.className = "print-schedule";
    const image = document.createElement("img");
    image.alt = t("Plate map");
    const details = [...get("ReportContent").children].slice(1).map((node) => node.cloneNode(true));
    printable.append(image, ...details);
    const cleanup = () => {
      document.body.classList.remove("planning-printing");
      printable.remove();
    };
    image.addEventListener("load", () => {
      document.body.classList.add("planning-printing");
      window.addEventListener("afterprint", cleanup, { once: true });
      window.print();
    }, { once: true });
    image.addEventListener("error", cleanup, { once: true });
    document.body.append(printable);
    image.src = report.figure.toDataURL("image/png");
  });

  get("CancelLabel").addEventListener("click", resetLabelForm);
  window.addEventListener("app:languagechange", () => {
    if (!plan) return;
    renderMap();
    if (!hasDraft()) updateSelection();
  });
  window.experimentalPlanning = { setOwner };
})();
