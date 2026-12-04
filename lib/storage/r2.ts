import 'server-only'

import { AwsClient } from 'aws4fetch'

// Cloudflare R2 through its S3-compatible API. The keys stay on the server:
// the browser only gets short-lived upload links from signUpload().

const UPLOAD_LINK_SECONDS = 60

type R2Config = {
  client: AwsClient
  bucketUrl: string
}

let config: R2Config | null = null

function getConfig(): R2Config {
  if (config) return config

  const accountId = process.env.R2_ACCOUNT_ID
  const accessKeyId = process.env.R2_ACCESS_KEY_ID
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY
  const bucket = process.env.R2_BUCKET
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error(
      'R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET.'
    )
  }

  config = {
    client: new AwsClient({
      accessKeyId,
      secretAccessKey,
      service: 's3',
      region: 'auto',
    }),
    bucketUrl: `https://${accountId}.r2.cloudflarestorage.com/${bucket}`,
  }
  return config
}

function objectUrl(bucketUrl: string, key: string): URL {
  const path = key.split('/').map(encodeURIComponent).join('/')
  return new URL(`${bucketUrl}/${path}`)
}

// Returns a URL the browser can PUT one file to. The content type and exact
// size are part of the signature, so the upload must send the same values.
export async function signUpload(
  key: string,
  contentType: string,
  size: number
): Promise<string> {
  const { client, bucketUrl } = getConfig()
  const url = objectUrl(bucketUrl, key)
  url.searchParams.set('X-Amz-Expires', String(UPLOAD_LINK_SECONDS))

  const signed = await client.sign(url.toString(), {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(size),
    },
    aws: { signQuery: true, allHeaders: true },
  })
  return signed.url
}

export async function deleteObject(key: string): Promise<boolean> {
  const { client, bucketUrl } = getConfig()
  const response = await client.fetch(objectUrl(bucketUrl, key).toString(), {
    method: 'DELETE',
  })
  return response.ok
}

// The size in bytes of a stored file, or null when there is no such file.
export async function getObjectSize(key: string): Promise<number | null> {
  const { client, bucketUrl } = getConfig()
  const response = await client.fetch(objectUrl(bucketUrl, key).toString(), {
    method: 'HEAD',
  })
  if (!response.ok) return null

  const size = Number(response.headers.get('content-length'))
  return Number.isInteger(size) && size > 0 ? size : null
}
