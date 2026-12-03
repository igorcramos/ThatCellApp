(() => {
  "use strict";

  const volumeFactors = Object.freeze({ uL: 1, mL: 1e3 });
  const concentrationFactors = Object.freeze({ "ng/mL": 1e-3, "ug/mL": 1, "mg/mL": 1e3 });

  function decimal(value) {
    const text = String(value ?? "").trim();
    // A single comma or dot is a decimal separator, never a thousands separator.
    if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(text)) return NaN;
    return Number(text.replace(",", "."));
  }

  const isPositive = (value) => Number.isFinite(value) && value > 0;
  const factor = (units, key) => Object.hasOwn(units, key) ? units[key] : NaN;

  function calculate(input) {
    const total = decimal(input.finalVolume) * factor(volumeFactors, input.volumeUnit);
    if (!isPositive(total)) return { error: "volumeError" };

    let fraction;
    if (input.mode === "ratio") {
      const parts = String(input.ratio ?? "").split(":");
      const denominator = decimal(parts[1]);
      if (parts.length !== 2 || parts[0].trim() !== "1" || !Number.isFinite(denominator) || denominator < 1) {
        return { error: "ratioError" };
      }
      fraction = 1 / denominator;
    } else if (input.mode === "concentration") {
      const stock = decimal(input.stockConcentration) * factor(concentrationFactors, input.stockUnit);
      const desired = decimal(input.finalConcentration) * factor(concentrationFactors, input.finalUnit);
      if (!isPositive(stock) || !isPositive(desired)) return { error: "concentrationError" };
      if (desired > stock) return { error: "stockError" };
      fraction = desired / stock;
    } else {
      return { error: "modeError" };
    }

    const stock = total * fraction;
    if (!isPositive(stock)) return { error: "rangeError" };
    return { stock, diluent: total - stock, total, small: stock < 1 };
  }

  const messages = {
    en: {
      title: "Antibody dilution calculator",
      description: "Calculate stock and diluent for the final mixture. Nothing is saved to your plate plan.",
      mode: "Calculate from", ratioMode: "Dilution ratio", concentrationMode: "Concentrations",
      ratio: "Dilution ratio", ratioHint: "Example: 1:200 means 1 part stock in 200 total parts.",
      stockConcentration: "Stock concentration", finalConcentration: "Desired final concentration",
      finalVolume: "Final mixture volume", unit: "Unit", calculate: "Calculate",
      stock: "Antibody stock", diluent: "Diluent", total: "Final volume",
      note: "The stock volume is below 1 µL. Check the range and accuracy of your pipette.",
      volumeError: "Enter a positive final volume in µL or mL.",
      ratioError: "Enter a ratio in the form 1:200. The second number must be at least 1.",
      concentrationError: "Enter positive concentrations using matching mass-per-volume units (ng/mL, µg/mL or mg/mL).",
      stockError: "The desired concentration cannot exceed the stock concentration.",
      modeError: "Choose a calculation mode.",
      rangeError: "The calculated stock volume is too small to represent.",
    },
    pt: {
      title: "Calculadora de diluição de anticorpos",
      description: "Calcule os volumes de estoque e diluente da mistura final. Nada é salvo no mapa da placa.",
      mode: "Calcular a partir de", ratioMode: "Proporção de diluição", concentrationMode: "Concentrações",
      ratio: "Proporção de diluição", ratioHint: "Exemplo: 1:200 significa 1 parte de estoque em 200 partes no total.",
      stockConcentration: "Concentração do estoque", finalConcentration: "Concentração final desejada",
      finalVolume: "Volume final da mistura", unit: "Unidade", calculate: "Calcular",
      stock: "Estoque de anticorpo", diluent: "Diluente", total: "Volume final",
      note: "O volume de estoque ficou abaixo de 1 µL. Confira a faixa e a precisão da sua pipeta.",
      volumeError: "Informe um volume final positivo em µL ou mL.",
      ratioError: "Informe a diluição no formato 1:200. O segundo número deve ser pelo menos 1.",
      concentrationError: "Informe concentrações positivas em unidades de massa por volume (ng/mL, µg/mL ou mg/mL).",
      stockError: "A concentração desejada não pode ser maior que a do estoque.",
      modeError: "Escolha um modo de cálculo.",
      rangeError: "O volume de estoque calculado é pequeno demais para exibir.",
    },
  };

  function mount() {
    const root = document.getElementById("antibodyDilutionCalculator");
    if (!root || root.dataset.dilutionMounted) return;
    root.dataset.dilutionMounted = "true";
    root.classList.add("antibody-dilution");
    const concentrationOptions = '<option value="ng/mL">ng/mL</option><option value="ug/mL" selected>µg/mL</option><option value="mg/mL">mg/mL</option>';
    root.innerHTML = [
      '<div class="table-panel planning-panel antibody-dilution-panel">',
      '<h3 data-dilution-text="title"></h3><p class="planning-muted" data-dilution-text="description"></p>',
      '<form class="antibody-dilution-form" novalidate>',
      '<label><span data-dilution-text="mode"></span><select name="mode"><option value="ratio" data-dilution-text="ratioMode"></option><option value="concentration" data-dilution-text="concentrationMode"></option></select></label>',
      '<label data-dilution-mode="ratio"><span data-dilution-text="ratio"></span><input name="ratio" type="text" autocomplete="off" placeholder="1:200" aria-describedby="antibodyDilutionRatioHint"><small id="antibodyDilutionRatioHint" data-dilution-text="ratioHint"></small></label>',
      '<div class="antibody-dilution-quantity" data-dilution-mode="concentration" hidden><label><span data-dilution-text="stockConcentration"></span><input name="stockConcentration" type="text" inputmode="decimal" autocomplete="off"></label><label><span data-dilution-text="unit"></span><select name="stockUnit" data-dilution-unit="stockConcentration">' + concentrationOptions + "</select></label></div>",
      '<div class="antibody-dilution-quantity" data-dilution-mode="concentration" hidden><label><span data-dilution-text="finalConcentration"></span><input name="finalConcentration" type="text" inputmode="decimal" autocomplete="off"></label><label><span data-dilution-text="unit"></span><select name="finalUnit" data-dilution-unit="finalConcentration">' + concentrationOptions + "</select></label></div>",
      '<div class="antibody-dilution-quantity"><label><span data-dilution-text="finalVolume"></span><input name="finalVolume" type="text" inputmode="decimal" autocomplete="off"></label><label><span data-dilution-text="unit"></span><select name="volumeUnit" data-dilution-unit="finalVolume"><option value="uL">µL</option><option value="mL">mL</option></select></label></div>',
      '<button type="submit" class="primary-button" data-dilution-text="calculate"></button>',
      "</form>",
      '<div aria-live="polite" aria-atomic="true">',
      '<p class="antibody-dilution-error" data-dilution-error hidden></p>',
      '<div data-dilution-results hidden><dl class="antibody-dilution-results">',
      '<div><dt data-dilution-text="stock"></dt><dd data-dilution-value="stock"></dd></div><div><dt data-dilution-text="diluent"></dt><dd data-dilution-value="diluent"></dd></div><div><dt data-dilution-text="total"></dt><dd data-dilution-value="total"></dd></div>',
      '</dl><p class="planning-muted" data-dilution-warning data-dilution-text="note" hidden></p></div></div></div>',
    ].join("");
    const form = root.querySelector("form");
    const error = root.querySelector("[data-dilution-error]");
    const result = root.querySelector("[data-dilution-results]");
    const warning = root.querySelector("[data-dilution-warning]");
    const locale = () => window.getAppLocale?.() || document.documentElement.lang || "en";
    const t = (key) => messages[locale().toLowerCase().startsWith("pt") ? "pt" : "en"][key];
    let submitted = false;

    function unitLabel(value, unit) {
      const number = new Intl.NumberFormat(locale(), {
        maximumSignificantDigits: 5,
        notation: value > 0 && (value < 0.001 || value >= 1e7) ? "scientific" : "standard",
      }).format(value);
      return number + " " + unit;
    }

    function render() {
      root.querySelectorAll("[data-dilution-mode]").forEach((element) => {
        element.hidden = element.dataset.dilutionMode !== form.elements.mode.value;
      });
      if (!submitted) {
        result.hidden = true;
        error.hidden = true;
        return;
      }
      const input = Object.fromEntries(new FormData(form));
      const output = calculate(input);
      error.hidden = !output.error;
      error.textContent = output.error ? t(output.error) : "";
      result.hidden = Boolean(output.error);
      if (output.error) return;
      result.querySelector('[data-dilution-value="stock"]').textContent = unitLabel(output.stock, "µL");
      result.querySelector('[data-dilution-value="diluent"]').textContent = unitLabel(output.diluent, "µL");
      result.querySelector('[data-dilution-value="total"]').textContent = unitLabel(output.total / volumeFactors[input.volumeUnit], input.volumeUnit === "mL" ? "mL" : "µL");
      warning.hidden = !output.small;
    }

    function translate() {
      root.querySelectorAll("[data-dilution-text]").forEach((element) => {
        element.textContent = t(element.dataset.dilutionText);
      });
      root.querySelectorAll("[data-dilution-unit]").forEach((element) => {
        element.setAttribute("aria-label", t(element.dataset.dilutionUnit) + " · " + t("unit"));
      });
      render();
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      submitted = true;
      render();
    });
    form.addEventListener("input", () => {
      submitted = false;
      render();
    });
    form.addEventListener("change", () => {
      render();
    });
    window.addEventListener("app:languagechange", translate);
    translate();
  }

  if (typeof module === "object" && module.exports) module.exports = { calculate };
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
    else mount();
  }
})();
