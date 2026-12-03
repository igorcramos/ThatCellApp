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

  function toggleGroup(group) {
    const remove = group.every((id) => selection.has(id));
    group.forEach((id) => remove ? selection.delete(id) : selection.add(id));
    updateSelection();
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
      cell.append(button(String(column + 1), () => toggleGroup(grid.map((row) => row[column]))));
      heading.append(cell);
    });
    const body = document.createElement("tbody");
    grid.forEach((row, index) => {
      const tr = body.insertRow();
      const cell = document.createElement("th");
      cell.scope = "row";
      cell.append(button(String.fromCharCode(65 + index), () => toggleGroup(row)));
      tr.append(cell);
      row.forEach((id) => {
        const well = plan.wells[id];
        const labels = plan.labels.filter((label) => well?.labels.includes(label.id));
        const details = [well?.sample, well?.condition, ...labels.map((label) => label.fluorophore)].filter(Boolean);
        const tile = button(id, () => toggleGroup([id]), "planning-well");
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
    const mapped = ids.filter((id) => plan.wells[id]).length;
    const hidden = Object.keys(plan.wells).length - mapped;
    const t = window.translateAppText ?? ((value) => value);
    get("Summary").textContent = `${mapped}/${ids.length} ${t("positions mapped")}`
      + (hidden ? ` · ${hidden} ${t("saved outside this format")}` : "");
  }

  function renderWellEditor() {
    changes.clear();
    labelChanges.clear();
    get("WellFields").disabled = !selection.size;
    const t = window.translateAppText ?? ((value) => value);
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
      checkbox.addEventListener("change", () => labelChanges.set(label.id, checkbox.checked));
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
    selection.clear();
    renderMap();
    renderWellEditor();
  }

  function renderPlan() {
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
    plan = plans.find((item) => item.id === planSelect.value);
    renderPlan();
    save();
  });
  get("New").addEventListener("click", () => {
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
    plan.format = format.value;
    renderLayout();
    save();
  });
  for (const key of ["rows", "columns"]) {
    get(key === "rows" ? "Rows" : "Columns").addEventListener("change", (event) => {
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
    const grid = positions();
    const ids = preset.value === "all" ? grid.flat() :
      preset.value === "60" ? grid.slice(1, 7).flatMap((row) => row.slice(1, 11)) :
        grid.slice(2, 6).flatMap((row) => row.slice(2, 10));
    selection.clear();
    ids.forEach((id) => selection.add(id));
    preset.value = "";
    updateSelection();
  });
  get("Deselect").addEventListener("click", () => {
    selection.clear();
    updateSelection();
  });

  wellForm.addEventListener("input", (event) => {
    if (fields.includes(event.target.name)) changes.add(event.target.name);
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
  get("CancelLabel").addEventListener("click", resetLabelForm);
  window.addEventListener("app:languagechange", () => {
    if (!plan) return;
    renderMap();
    updateSelection();
  });
  window.experimentalPlanning = { setOwner };
})();
