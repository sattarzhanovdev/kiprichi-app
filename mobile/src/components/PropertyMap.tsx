import React, { Children, forwardRef, isValidElement, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { LayoutChangeEvent, Platform, StyleSheet, View } from 'react-native';
import NativeMap, { Circle, Marker, MapViewProps, MapMarkerProps, Region } from 'react-native-maps';
import { WebView } from 'react-native-webview';
import { Circle as YaCircle, Marker as YaMarker, Yamap, YamapInstance, type YamapRef } from 'react-native-yamap-plus';

import { API_URL } from '@/api/client';

import { colors } from '@/theme/tokens';
import { T } from './ui';

export { Circle };
export type MapHandle = { animateToRegion: (region: Region, duration?: number) => void };

type PriceMarkerProps = MapMarkerProps & { mapLabel?: string; mapActive?: boolean; mapGrouped?: boolean };
export function PropertyMarker({ mapLabel: _label, mapActive: _active, mapGrouped: _grouped, ...props }: PriceMarkerProps) {
  return <Marker {...props} />;
}

const html = `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="referrer" content="strict-origin-when-cross-origin">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous">
<style>
html,body,#map{height:100%;margin:0;background:#e9e3db}
.leaflet-marker-icon{width:max-content!important;height:auto!important;transform-origin:center}
.pin{display:block;transform:translate(-50%,-50%);padding:4px 8px;border:1px solid ${colors.ember};
border-radius:12px;background:white;font:600 12px system-ui;color:#15191e;white-space:nowrap}
.pin.active,.pin.dot{background:${colors.ember};color:white}
.pin.dot{width:12px;height:12px;padding:0;border:2px solid white;border-radius:50%}
</style></head><body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script>
<script>
const send = (type, data) => window.ReactNativeWebView.postMessage(JSON.stringify({type, data}));
if (!window.L) {
  send('unavailable');
} else {
  const map = L.map('map', {zoomControl:false, zoomSnap:0.25});
  const overlays = L.layerGroup().addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom:19, attribution:'© OpenStreetMap'
  }).addTo(map).once('tileerror', () => send('tileError'));
  window.goTo = (r, animate) => map.fitBounds([
    [r.latitude-r.latitudeDelta/2,r.longitude-r.longitudeDelta/2],
    [r.latitude+r.latitudeDelta/2,r.longitude+r.longitudeDelta/2]
  ], {animate, maxZoom:19});
  window.setFeatures = (features) => {
    overlays.clearLayers();
    features.forEach((entry, index) => {
      const point = [entry.latitude, entry.longitude];
      if (entry.radius !== undefined) {
        L.circle(point, {radius:entry.radius, color:'${colors.ember}', fillOpacity:0.25, interactive:false}).addTo(overlays);
        return;
      }
      const element = document.createElement('span');
      element.className = 'pin' + (entry.active ? ' active' : '') + (entry.label ? '' : ' dot');
      element.textContent = entry.label || '';
      L.marker(point, {icon:L.divIcon({html:element, className:'', iconAnchor:[0,0]}),
        draggable:entry.draggable, bubblingMouseEvents:false}).addTo(overlays)
        .on('click', () => send('marker', index))
        .on('dragend', (event) => send('drag', {index, point:event.target.getLatLng()}));
    });
  };
  map.on('moveend', () => {
    const center = map.getCenter(), bounds = map.getBounds();
    send('move', {latitude:center.lat, longitude:center.lng,
      latitudeDelta:bounds.getNorth()-bounds.getSouth(), longitudeDelta:bounds.getEast()-bounds.getWest()});
  });
  map.on('click', (event) => send('press', event.latlng));
  map.on('contextmenu', (event) => send('longPress', event.latlng));
  send('ready');
}
</script></body></html>`;

const source = { html, baseUrl: 'https://188.166.241.53/' };
type MapProps = Pick<MapViewProps, 'style' | 'children' | 'initialRegion' | 'onRegionChangeComplete' | 'onPress' | 'onLongPress'
  | 'pointerEvents' | 'scrollEnabled' | 'zoomEnabled' | 'rotateEnabled' | 'pitchEnabled' | 'showsBuildings' | 'showsCompass'>;
const script = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

/** Ключ Яндекс MapKit. Без ключа остаются прежние карты (Apple / OpenStreetMap). */
const YANDEX_KEY = process.env.EXPO_PUBLIC_YANDEX_MAPKIT_KEY || '';
let yandexReady = false;
function yandexEnabled() {
  if (!YANDEX_KEY) return false;
  if (!yandexReady) {
    try { YamapInstance.init(YANDEX_KEY); yandexReady = true; } catch { return false; }
  }
  return true;
}

export const PropertyMap = forwardRef<MapHandle, MapProps>(function PropertyMap(props, ref) {
  if (yandexEnabled()) return <YandexMap {...props} ref={ref} />;
  if (Platform.OS === 'android') return <AndroidMap {...props} ref={ref} />;
  return <NativeMap {...props} ref={ref as React.Ref<NativeMap>} />;
});

const AndroidMap = forwardRef<MapHandle, MapProps>(function AndroidMap(props, ref) {
  const browser = useRef<WebView<Record<never, never>>>(null);
  const initial = useRef(props.initialRegion);
  const pending = useRef<Region | null>(null);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const sentMarkers = useRef<PriceMarkerProps[]>([]);
  const locked = props.scrollEnabled === false;

  useImperativeHandle(ref, () => ({
    animateToRegion(region) {
      if (ready) browser.current?.injectJavaScript(`goTo(${script(region)},true);true;`);
      else pending.current = region;
    },
  }), [ready]);

  useEffect(() => {
    if (!ready) return;
    const markers: PriceMarkerProps[] = [];
    const entries: {latitude: number; longitude: number; radius?: number; label?: string; active?: boolean; draggable?: boolean}[] = Children.toArray(props.children).flatMap((child) => {
      if (isValidElement<PriceMarkerProps>(child) && child.type === PropertyMarker) {
        markers.push(child.props);
        return [{ ...child.props.coordinate, label: child.props.mapLabel, active: child.props.mapActive, draggable: child.props.draggable }];
      }
      return [];
    });
    sentMarkers.current = markers;
    Children.forEach(props.children, (child) => {
      if (isValidElement<{center: {latitude: number; longitude: number}; radius: number}>(child) && child.type === Circle) {
        entries.push({ ...child.props.center, radius: child.props.radius });
      }
    });
    browser.current?.injectJavaScript(`setFeatures(${script(entries)});true;`);
  }, [props.children, ready]);

  return (
    <View style={props.style} pointerEvents={props.pointerEvents}>
      <WebView<Record<never, never>> ref={browser} source={source} style={{ flex: 1 }} scrollEnabled={false}
        originWhitelist={['*']} onShouldStartLoadWithRequest={({ url }) => url === 'about:blank' || url === source.baseUrl}
        onError={() => setUnavailable(true)}
        onMessage={({ nativeEvent }) => {
          let message;
          try { message = JSON.parse(nativeEvent.data); } catch { return; }
          const { type, data } = message ?? {};
          if (type === 'ready') {
            const region = pending.current ?? initial.current;
            const lock = locked ? 'map.dragging.disable();map.touchZoom.disable();map.doubleClickZoom.disable();map.scrollWheelZoom.disable();' : '';
            if (region) browser.current?.injectJavaScript(`goTo(${script(region)},false);${lock}true;`);
            setReady(true);
          } else if (type === 'unavailable') {
            setUnavailable(true);
          } else if (type === 'move' && data && ['latitude', 'longitude', 'latitudeDelta', 'longitudeDelta'].every(key => Number.isFinite(data[key]))) {
            if (!locked) props.onRegionChangeComplete?.(data, { isGesture: true });
          } else if (type === 'marker') {
            sentMarkers.current[data]?.onPress?.({ stopPropagation() {} } as Parameters<NonNullable<MapMarkerProps['onPress']>>[0]);
          } else if (type === 'press' || type === 'longPress' || type === 'drag') {
            const point = type === 'drag' ? data?.point : data;
            if (!Number.isFinite(point?.lat) || !Number.isFinite(point?.lng)) return;
            const event = { nativeEvent: { coordinate: { latitude: point.lat, longitude: point.lng } } };
            if (type === 'drag') sentMarkers.current[data.index]?.onDragEnd?.(event as Parameters<NonNullable<MapMarkerProps['onDragEnd']>>[0]);
            else if (type === 'press') props.onPress?.(event as Parameters<NonNullable<MapViewProps['onPress']>>[0]);
            else props.onLongPress?.(event as Parameters<NonNullable<MapViewProps['onLongPress']>>[0]);
          }
        }}
      />
      {unavailable ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { justifyContent: 'center', alignItems: 'center' }]}>
        <T v="bodySm">Карта временно недоступна</T>
      </View> : null}
    </View>
  );
});

// ---------------- Яндекс MapKit ----------------
// Пересчёт «регион с дельтами» ⇄ «центр + zoom» (веб-меркатор, тайл 256 точек).
const zoomFor = (region: Region, width: number) =>
  Math.max(2, Math.min(19, Math.log2((360 * (width / 256)) / Math.max(region.longitudeDelta, 1e-6))));
const regionFor = (lat: number, lon: number, zoom: number, width: number, height: number): Region => {
  const longitudeDelta = (360 * (width / 256)) / 2 ** zoom;
  return { latitude: lat, longitude: lon, longitudeDelta, latitudeDelta: longitudeDelta * (height / width) * Math.cos((lat * Math.PI) / 180) };
};

/** MapKit рисует метку только из картинки: PNG в стиле PriceMarker рисует сервер (в 3x; MapKit сам делит на плотность экрана). */
const pinUri = (m: PriceMarkerProps) => {
  const style = !m.mapLabel ? 'pin' : m.mapGrouped ? 'group' : m.mapActive ? 'active' : 'price';
  return `${API_URL}/api/v1/geo/map-pin.png?style=${style}&label=${encodeURIComponent(m.mapLabel ?? '')}`;
};

const YandexMap = forwardRef<MapHandle, MapProps>(function YandexMap(props, ref) {
  const map = useRef<YamapRef>(null);
  const size = useRef({ width: 390, height: 300 });
  const locked = props.scrollEnabled === false;

  useImperativeHandle(ref, () => ({
    animateToRegion(region, duration = 300) {
      map.current?.setCenter({ lat: region.latitude, lon: region.longitude }, zoomFor(region, size.current.width), 0, 0, duration / 1000);
    },
  }), []);

  const markers: PriceMarkerProps[] = [];
  const circles: { center: { latitude: number; longitude: number }; radius: number; strokeColor?: string; fillColor?: string; strokeWidth?: number }[] = [];
  Children.forEach(props.children, (child) => {
    if (isValidElement<PriceMarkerProps>(child) && child.type === PropertyMarker) markers.push(child.props);
    else if (isValidElement<(typeof circles)[number]>(child) && child.type === Circle) circles.push(child.props);
  });
  // Яндекс не умеет перетаскивать метки: «перетаскиваемая» метка переносится нажатием на карту.
  const draggable = markers.find((m) => m.draggable);
  const pointEvent = (lat: number, lon: number) => ({ nativeEvent: { coordinate: { latitude: lat, longitude: lon } } });
  const start = props.initialRegion;

  return (
    <View style={props.style} pointerEvents={props.pointerEvents}
      onLayout={(e: LayoutChangeEvent) => { size.current = { width: e.nativeEvent.layout.width || 390, height: e.nativeEvent.layout.height || 300 }; }}>
      <Yamap ref={map} style={StyleSheet.absoluteFill}
        initialRegion={start ? { lat: start.latitude, lon: start.longitude, zoom: zoomFor(start, 390) } : undefined}
        scrollGesturesDisabled={locked} zoomGesturesDisabled={props.zoomEnabled === false || locked}
        rotateGesturesDisabled={props.rotateEnabled === false || locked} tiltGesturesDisabled={props.pitchEnabled === false || locked}
        onCameraPositionChangeEnd={(e) => {
          const { point, zoom } = e.nativeEvent;
          if (!locked && e.nativeEvent.finished !== false) {
            props.onRegionChangeComplete?.(regionFor(point.lat, point.lon, zoom, size.current.width, size.current.height), { isGesture: e.nativeEvent.reason === 'GESTURES' });
          }
        }}
        onMapPress={(e) => {
          const { lat, lon } = e.nativeEvent;
          if (draggable?.onDragEnd) draggable.onDragEnd(pointEvent(lat, lon) as Parameters<NonNullable<MapMarkerProps['onDragEnd']>>[0]);
          else props.onPress?.(pointEvent(lat, lon) as Parameters<NonNullable<MapViewProps['onPress']>>[0]);
        }}
        onMapLongPress={(e) => props.onLongPress?.(pointEvent(e.nativeEvent.lat, e.nativeEvent.lon) as Parameters<NonNullable<MapViewProps['onLongPress']>>[0])}>
        {circles.map((c, i) => (
          <YaCircle key={`c${i}`} center={{ lat: c.center.latitude, lon: c.center.longitude }} radius={c.radius}
            strokeColor={c.strokeColor ?? colors.ember} fillColor={c.fillColor ?? colors.emberGlow} strokeWidth={c.strokeWidth ?? 2} />
        ))}
        {markers.map((m, i) => (
          <YaMarker key={`m${i}:${m.coordinate.latitude}:${m.coordinate.longitude}:${m.mapActive ? 1 : 0}`}
            point={{ lat: m.coordinate.latitude, lon: m.coordinate.longitude }} zIndex={m.mapActive ? 2 : 1} handled
            source={{ uri: pinUri(m) }} scale={1}
            onPress={() => m.onPress?.({ stopPropagation() {} } as Parameters<NonNullable<MapMarkerProps['onPress']>>[0])} />
        ))}
      </Yamap>
    </View>
  );
});

