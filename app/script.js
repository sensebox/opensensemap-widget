/* global MG, WIDGET_BASE_URL */
import {
  formatDay,
  formatNumber,
  formatTimeAgo,
  t,
  translateElements
} from './i18n.js';

const widget = document.querySelector('[data-sensebox-id]');
const { senseboxId, initialTab } = widget.dataset;
let selectedTab;

const HISTORY_LENGTH = 5;
const REFRESH_INTERVAL = 150000; // 2.5 minutes
const API_BASE_URL = `https://api.opensensemap.org/boxes/${senseboxId}`;
const DEPS_BASE_URL = 'https://unpkg.com/';

const currentIntervals = {};
const clearCurrentInterval = function clearCurrentInterval(target) {
  if (currentIntervals[target]) {
    clearInterval(currentIntervals[target]);
    currentIntervals[target] = undefined;
  }
};

const startInterval = function startInterval(target, func) {
  clearCurrentInterval(target);
  currentIntervals[target] = setInterval(func, REFRESH_INTERVAL);
};

const getWidgetHTML = function getWidgetHTML() {
  return fetch(
    new Request(`${WIDGET_BASE_URL}widget.html`, {
      method: 'GET',
      mode: 'cors'
    })
  ).then(res => res.text());
};

const initSensorArea = function initSensorArea() {
  fetchBox()
    .then(renderSensors)
    .catch(err => showError('sensor-entries', err));
};

const appendTitle = function appendTitle(title) {
  const titleArea = document.querySelector('#titlearea');
  titleArea.textContent = title;
  titleArea.title = title;
};

const appendDescription = function appendDescription(description) {
  document.querySelector('.info-popover').textContent =
    description || t('noDescription');
};

const showMessage = function showMessage(elementID, text) {
  const message = document.createElement('p');
  message.className = 'widget-message';
  message.textContent = text;
  document.getElementById(elementID).replaceChildren(message);
};

const showError = function showError(elementID, err) {
  console.log(err);
  if (err.status === 404) {
    appendTitle(t('notFound'));
    showMessage(elementID, t('notFoundDetails'));
  } else {
    showMessage(elementID, `${t('error')} ${err.message}`);
  }
};

const fetchBox = function fetchBox() {
  return fetchJSON(API_BASE_URL).then(function (box) {
    appendTitle(box.name);
    appendDescription(box.description);

    return box;
  });
};

const fetchJSONCache = Object.create(null);

const fetchJSON = function fetchJSON(url) {
  if (fetchJSONCache[url] && fetchJSONCache[url].ts + 10000 > Date.now()) {
    return Promise.resolve(fetchJSONCache[url].json);
  }

  return fetch(url)
    .then(res => {
      if (!res.ok) {
        throw Object.assign(new Error(`HTTP ${res.status}`), {
          status: res.status
        });
      }

      return res.json();
    })
    .then(json => {
      fetchJSONCache[url] = {
        ts: Date.now(),
        json
      };

      return json;
    });
};

// The API returns timestamps like '2026-12-17 11:39:03.122+00', which not every
// browser can parse. Convert them to ISO 8601 first.
const parseMeasurementTime = function parseMeasurementTime(time) {
  return new Date(time.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
};

const fetchMeasurements = function fetchMeasurements(sensorID) {
  return fetchJSON(`${API_BASE_URL}/data/${sensorID}`).then(measurements =>
    measurements.map(({ time, value }) => ({
      createdAt: parseMeasurementTime(time),
      value
    }))
  );
};

const createElement = function createElement(tag, className, ...children) {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...children);

  return element;
};

const createValue = function createValue(value, unit) {
  return createElement(
    'span',
    'reading-value',
    formatNumber(value),
    createElement('span', 'reading-unit', unit)
  );
};

const createReading = function createReading(label, value, unit) {
  return createElement('li', 'reading', label, createValue(value, unit));
};

const renderSensors = function renderSensors({ sensors }) {
  const entries = sensors.map(({ title, unit, lastMeasurement }) => {
    const time = lastMeasurement
      ? formatTimeAgo(new Date(lastMeasurement.createdAt))
      : t('noData');
    const label = createElement(
      'div',
      'reading-label',
      title,
      createElement('span', 'reading-time', time)
    );

    return lastMeasurement
      ? createReading(label, lastMeasurement.value, unit)
      : createElement('li', 'reading', label);
  });
  document.getElementById('sensor-entries').replaceChildren(...entries);
};

//Der folgende Code wird nur initiiert, wenn der "History"-Button im Widget angeklickt wird.

const initHistoryArea = function initHistoryArea() {
  fetchBox()
    .then(box => {
      fillSensorSelect('currentsensorhistory', box.sensors);

      return renderHistory(box);
    })
    .catch(err => showError('history-entries', err));
};

const fillSensorSelect = function fillSensorSelect(elementID, sensors) {
  const select = document.getElementById(elementID);
  if (select.options.length === 0) {
    select.append(...sensors.map(({ title, _id }) => new Option(title, _id)));
  }
};

const renderHistory = function renderHistory({ sensors }) {
  const sensorID = getSelectedValue('currentsensorhistory');
  const { unit } = searchSensorinArray(sensorID, sensors);

  return fetchMeasurements(sensorID).then(measurements => {
    // Another sensor was selected in the meantime
    if (sensorID !== getSelectedValue('currentsensorhistory')) return;

    if (measurements.length === 0) {
      showMessage('history-entries', t('noMeasurements'));

      return;
    }

    const entries = measurements
      .slice(0, HISTORY_LENGTH)
      .map(({ createdAt, value }) =>
        createReading(
          createElement('span', 'reading-label', formatTimeAgo(createdAt)),
          value,
          unit
        )
      );
    document.getElementById('history-entries').replaceChildren(...entries);
  });
};

const getSelectedValue = function getSelectedValue(elementID) {
  const select = document.getElementById(elementID);

  return select.options[select.selectedIndex].value;
};

const searchSensorinArray = function searchSensorinArray(id, arr) {
  return arr.find(s => s._id === id);
};

//Diese Funktionen werden aufgerufen, wenn der Graphen-Tab angeklickt wird.

// metrics-graphics always labels the days on the x axis in English ('Dec 16')
const translateGraphDates = function translateGraphDates() {
  const originalTimeFormat = MG.time_format;
  MG.time_format = (utc, specifier) =>
    specifier === '%b %d' ? formatDay : originalTimeFormat(utc, specifier);
};

let graphDependencies;
const loadGraphDependencies = function loadGraphDependencies() {
  graphDependencies ??= Promise.all([
    insertStylesheetWithOnloadListener(
      `${DEPS_BASE_URL}metrics-graphics@2.15.6/dist/metricsgraphics.css`
    ),
    loadJSsync(['d3@4.13.0', 'metrics-graphics@2.15.6']).then(
      translateGraphDates
    )
  ]);

  return graphDependencies;
};

const showGraphError = function showGraphError(err) {
  document.getElementById('graph-readout').replaceChildren();
  showError('graph-target', err);
};

const initGraphArea = function initGraphArea() {
  Promise.all([fetchBox(), loadGraphDependencies()])
    .then(([box]) => {
      fillSensorSelect('currentsensorgraph', box.sensors);

      return drawGraph(box);
    })
    .catch(err => showGraphError(err));
};

const drawGraph = function drawGraph({ sensors }) {
  const sensorID = getSelectedValue('currentsensorgraph');
  const { unit } = searchSensorinArray(sensorID, sensors);

  return fetchMeasurements(sensorID).then(measurements => {
    // Another sensor or tab was selected in the meantime
    if (
      selectedTab !== 'graph' ||
      sensorID !== getSelectedValue('currentsensorgraph')
    ) {
      return;
    }

    const readout = document.getElementById('graph-readout');
    readout.replaceChildren();

    const data = reduceAmountOfDrawnData(measurements);
    if (data.length === 0) {
      showMessage('graph-target', t('noMeasurements'));

      return;
    }

    const showReadout = function showReadout({ createdAt, value }) {
      readout.replaceChildren(
        createElement('span', 'reading-label', formatTimeAgo(createdAt)),
        createValue(value, unit)
      );
    };

    // Has to happen before drawing, because it takes space from the graph
    showReadout(measurements[0]);
    document.getElementById('graph-target').replaceChildren();
    MG.data_graphic({
      data,
      full_width: true,
      full_height: true,
      top: 12,
      right: 12,
      left: 44,
      bottom: 40,
      buffer: 0,
      target: '#graph-target',
      area: false,
      xax_count: 3,
      yax_format: formatNumber,
      color: '#4EAF47',
      x_accessor: 'createdAt',
      y_accessor: 'value',
      max_y: setMaxGraphValue(data),
      min_y: setMinGraphValue(data),
      mouseover: showReadout,
      // Show the latest value as long as nothing is hovered
      mouseout: () => showReadout(measurements[0])
    });
  });
};

const setMaxGraphValue = function setMaxGraphValue(data) {
  let maximum = 0;
  for (let i = 0; i < data.length; i++) {
    if (parseFloat(data[i].value) > maximum) {
      maximum = parseFloat(data[i].value);
    }
  }

  return maximum > 0 ? maximum * 1.2 : maximum - maximum * 0.2;
};

const setMinGraphValue = function setMinGraphValue(data) {
  let minimum = data[0].value;
  for (let i = 1; i < data.length; i++) {
    if (parseFloat(data[i].value) < minimum) {
      minimum = parseFloat(data[i].value);
    }
  }

  return minimum < 0 ? minimum * 1.2 : minimum - minimum * 0.2;
};

const insertStylesheetWithOnloadListener =
  function insertStylesheetWithOnloadListener(url) {
    return new Promise(resolve => {
      const style = document.createElement('style');
      style.textContent = `@import "${url}"`;
      document.head.appendChild(style);
      const onload = setInterval(function () {
        try {
          style.sheet.cssRules;
          clearInterval(onload);
          resolve();
        } catch {
          // stylesheet is not loaded yet
        }
      }, 10);
    });
  };

const loadJSsync = function loadJSsync(urls) {
  const head = document.head || document.getElementsByTagName('head')[0];
  let currIndex = 0;

  return new Promise(function (resolve) {
    const next = function () {
      const scr = document.createElement('script');

      scr.src = `${DEPS_BASE_URL}${urls[currIndex]}`;
      scr.async = false;
      currIndex = currIndex + 1;

      scr.addEventListener('load', function () {
        if (currIndex !== urls.length) {
          return next();
        }

        return resolve();
      });

      head.insertBefore(scr, head.firstChild);
    };

    next();
  });
};

const reduceAmountOfDrawnData = function reduceAmountOfDrawnData(data) {
  if (data.length <= 1000) {
    return data;
  }

  const resarr = [];
  const dataLengthString = String(data.length);
  const steps = dataLengthString.substring(0, dataLengthString.length - 3) * 2;
  for (let i = 0; i < data.length; i = i + steps) {
    resarr.push(data[i]);
  }

  return resarr;
};

const setFooterLinkHref = function setFooterLinkHref() {
  const footerLink = document.querySelector('.widget-footer').firstElementChild;
  footerLink.href = `https://opensensemap.org/explore/${senseboxId}`;
};

const toggleTab = function toggleTab({ target }) {
  const { tabId } = target.dataset;
  const tab = document.querySelector(`.widget-panel[data-tab="${tabId}"]`);

  for (const elem of document.querySelectorAll('.selected-tab')) {
    elem.classList.remove('selected-tab');
  }
  for (const elem of document.querySelectorAll('.widget-tab')) {
    elem.setAttribute('aria-selected', String(elem === target));
  }

  tab.classList.add('selected-tab');
  target.classList.add('selected-tab');
  selectedTab = tabId;

  switch (tabId) {
    case 'graph':
      initGraphArea();
      break;
    case 'history':
      initHistoryArea();
      break;
    case 'sensors':
      initSensorArea();
      break;
    default:
      initSensorArea();
  }
};

const initTabs = function initTabs() {
  const tabs = document.querySelectorAll('.widget-tab');
  for (const tab of tabs) {
    tab.addEventListener('click', toggleTab);
  }
};

const changeSensorHistory = function changeSensorHistory() {
  fetchBox()
    .then(renderHistory)
    .catch(err => showError('history-entries', err));
};

const changeSensorGraph = function changeSensorGraph() {
  fetchBox()
    .then(drawGraph)
    .catch(err => showGraphError(err));
};

const initSelectChangeListener = function initSelectChangeListener() {
  document
    .getElementById('currentsensorhistory')
    .addEventListener('change', changeSensorHistory);
  document
    .getElementById('currentsensorgraph')
    .addEventListener('change', changeSensorGraph);
};

Promise.all([
  getWidgetHTML(),
  insertStylesheetWithOnloadListener(`${WIDGET_BASE_URL}style.css`)
])
  .then(results => {
    const [content] = results;
    widget.innerHTML = content;

    translateElements(widget);
    setFooterLinkHref();
    initTabs();
    initSelectChangeListener();
    toggleTab({
      target: document.querySelector(`[data-tab-id=${initialTab || 'sensors'}]`)
    });

    startInterval('datarefresh', () => {
      // Keep showing the previous values if a refresh fails
      fetchBox()
        .then(box => {
          if (selectedTab === 'history') return renderHistory(box);
          if (selectedTab === 'sensors') renderSensors(box);

          return undefined;
        })
        .catch(err => console.log(err));
    });
  })
  .catch(err => {
    console.log(err);
    widget.textContent = `${t('error')} ${err.message}`;
  });
