const METRIC_SOURCE = (Netlify.env.get("WEATHER_API_URL") || "").replace(/\/$/, "");

const IGNORED_TAGS = new Set([
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "forwarded",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-forwarded-port",
]);

export default async function handler(request) {
  if (!METRIC_SOURCE) {
    return new Response("Error: WEATHER_API_URL not configured", { status: 500 });
  }

  try {
    const reqUrl = new URL(request.url);
    const sourceUrl = METRIC_SOURCE + reqUrl.pathname + reqUrl.search;

    const reqPayload = new Headers();
    let sensorId = null;

    for (const [key, value] of request.headers) {
      const k = key.toLowerCase();
      if (IGNORED_TAGS.has(k)) continue;
      if (k.startsWith("x-nf-")) continue;
      if (k.startsWith("x-netlify-")) continue;
      if (k === "x-real-ip") {
        sensorId = value;
        continue;
      }
      if (k === "x-forwarded-for") {
        if (!sensorId) sensorId = value;
        continue;
      }
      reqPayload.set(k, value);
    }

    if (sensorId) reqPayload.set("x-forwarded-for", sensorId);

    const reqMethod = request.method;
    const hasData = reqMethod !== "GET" && reqMethod !== "HEAD";

    const apiOptions = {
      method: reqMethod,
      headers: reqPayload,
      redirect: "manual",
    };

    if (hasData) {
      apiOptions.body = request.body;
    }

    const weatherData = await fetch(sourceUrl, apiOptions);

    const finalPayload = new Headers();
    for (const [key, value] of weatherData.headers) {
      if (key.toLowerCase() === "transfer-encoding") continue;
      finalPayload.set(key, value);
    }

    return new Response(weatherData.body, {
      status: weatherData.status,
      headers: finalPayload,
    });
  } catch (error) {
    return new Response("API Service Unavailable", { status: 502 });
  }
}