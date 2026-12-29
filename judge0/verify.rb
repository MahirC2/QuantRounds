# Run from the private Judge0 server container. No host port or external service.
require "net/http"
require "json"
require "base64"
require "timeout"

def request(method, path, body = nil)
  request = method.new(path)
  request["X-Auth-Token"] = ENV.fetch("AUTHN_TOKEN")
  request["X-Auth-User"] = ENV.fetch("AUTHZ_TOKEN") if method == Net::HTTP::Delete
  if body
    request["Content-Type"] = "application/json"
    request.body = JSON.generate(body)
  end
  result = Net::HTTP.start("127.0.0.1", 2358, nil, open_timeout: 3, read_timeout: 5) { |http| http.request(request) }
  abort "Judge0 returned HTTP #{result.code}" unless result.is_a?(Net::HTTPSuccess)
  JSON.parse(result.body)
end

source = <<~CPP
  #include <bit>
  #include <iostream>
  #if !defined(__linux__) || !defined(__x86_64__) || defined(__wasm__) || __cplusplus < 202002L
  #error Native x86-64 Linux C++20 is required
  #endif
  int main() {
    std::cout << "linux-x86_64 " << __cplusplus << " " << __VERSION__ << " " << std::popcount(7u);
  }
CPP

settings = request(Net::HTTP::Get, "/config_info")
%w[enable_network allow_enable_network enable_callbacks enable_additional_files].each do |name|
  abort "Unexpected Judge0 setting: #{name}" unless settings[name] == false
end

job = request(Net::HTTP::Post, "/submissions?base64_encoded=true&wait=false",
  language_id: 1054, compiler_options: "-std=c++20", enable_network: false,
  source_code: Base64.strict_encode64(source), cpu_time_limit: 2,
  wall_time_limit: 3, memory_limit: 131072, max_file_size: 16)
path = "/submissions/" + job.fetch("token")
result = Timeout.timeout(70) do
  loop do
    sleep 0.5
    data = request(Net::HTTP::Get, path + "?base64_encoded=true&fields=status,stdout,time,memory,message,compile_output,stderr")
    break data unless [1, 2].include?(data.fetch("status").fetch("id"))
  end
end
request(Net::HTTP::Delete, path + "?base64_encoded=true&fields=status")
unless result.dig("status", "id") == 3
  warn result["status"].inspect
  %w[message compile_output stderr].each do |field|
    warn Base64.decode64(result[field])[0, 800] if result[field]
  end
  abort "Native Judge0 probe failed"
end
output = Base64.decode64(result.fetch("stdout")).strip
expected = "linux-x86_64 202002 #{File.read('/api/gcc-version').strip} 3"
abort "Unexpected C++20 probe result" unless output == expected && result["time"] && result["memory"]
puts "Judge0 CE #{ENV.fetch('JUDGE0_VERSION')} compiled and ran native C++20 on Linux x86-64 with GCC #{output.split[2]} (#{result['time']}s, #{result['memory']} KiB)."
