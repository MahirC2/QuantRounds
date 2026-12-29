require "net/http"
require "json"

workers = ARGV.first == "workers"
uri = URI(workers ? "http://judge0:2358/workers" : "http://127.0.0.1:2358/languages/1054")
req = Net::HTTP::Get.new(uri)
req["X-Auth-Token"] = ENV.fetch("AUTHN_TOKEN")
response = Net::HTTP.start(uri.host, uri.port, nil, open_timeout: 2, read_timeout: 2) { |http| http.request(req) }
exit 1 unless response.is_a?(Net::HTTPSuccess)
result = JSON.parse(response.body)
if workers
  exit result.any? { |q| q["queue"] == ENV.fetch("JUDGE0_VERSION") && q["available"].to_i >= ENV.fetch("COUNT").to_i }
else
  exit result["id"] == 1054
end
