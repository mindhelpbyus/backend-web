#!/usr/bin/env python3
"""
Simple HTTP server to serve the API Explorer and proxy requests to LocalStack.
This eliminates CORS issues by serving from the same origin.
"""

import http.server
import socketserver
import urllib.request
import urllib.parse
import json
import os
from urllib.error import HTTPError

class CORSHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.end_headers()

    def do_POST(self):
        # Handle Lambda invocation proxy
        if self.path.startswith('/lambda-proxy/'):
            self.handle_lambda_proxy()
        # Handle API Gateway proxy (both local and AWS)
        elif self.path.startswith('/api-proxy') or self.path.startswith('/aws-api-proxy') or self.path.startswith('/api/'):
            self.handle_api_proxy()
        else:
            super().do_POST()

    def do_GET(self):
        # Handle API Gateway proxy for GET requests (both local and AWS)
        if self.path.startswith('/api-proxy') or self.path.startswith('/aws-api-proxy') or self.path.startswith('/api/'):
            self.handle_api_proxy()
        else:
            super().do_GET()

    def do_PUT(self):
        # Handle API Gateway proxy for PUT requests (both local and AWS)
        if self.path.startswith('/api-proxy') or self.path.startswith('/aws-api-proxy') or self.path.startswith('/api/'):
            self.handle_api_proxy()
        else:
            super().do_PUT()

    def do_DELETE(self):
        # Handle API Gateway proxy for DELETE requests (both local and AWS)
        if self.path.startswith('/api-proxy') or self.path.startswith('/aws-api-proxy') or self.path.startswith('/api/'):
            self.handle_api_proxy()
        else:
            super().do_DELETE()

    def handle_lambda_proxy(self):
        try:
            # Extract function name from path
            function_name = self.path.replace('/lambda-proxy/', '')
            
            # Read request body
            content_length = int(self.headers.get('Content-Length', 0))
            post_data = self.rfile.read(content_length)
            
            # Forward to LocalStack Lambda API
            localstack_url = f'http://localhost:4566/2015-03-31/functions/{function_name}/invocations'
            
            req = urllib.request.Request(
                localstack_url,
                data=post_data,
                headers={'Content-Type': 'application/json'}
            )
            
            with urllib.request.urlopen(req) as response:
                result = response.read()
                
            # Send response back to browser
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(result)
            
        except HTTPError as e:
            error_response = {
                'errorMessage': f'Lambda invocation failed: {e.code} {e.reason}',
                'errorType': 'LambdaInvocationError'
            }
            self.send_response(e.code)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps(error_response).encode())
            
        except Exception as e:
            error_response = {
                'errorMessage': f'Proxy error: {str(e)}',
                'errorType': 'ProxyError'
            }
            self.send_response(500)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps(error_response).encode())

    def handle_api_proxy(self):
        try:
            # Extract API path from proxy path
            # /api-proxy/auth/signup -> /auth/signup
            # /aws-api-proxy/auth/signup -> /auth/signup (for AWS)
            # /api/auth/signup -> /auth/signup (for normalized explorer)
            if self.path.startswith('/aws-api-proxy'):
                api_path = self.path.replace('/aws-api-proxy', '')
                is_aws_request = True
            elif self.path.startswith('/api-proxy'):
                api_path = self.path.replace('/api-proxy', '')
                is_aws_request = False
            elif self.path.startswith('/api/'):
                api_path = self.path.replace('/api', '')
                is_aws_request = False
            else:
                api_path = self.path
                is_aws_request = False
            
            # Read request body for POST/PUT requests
            content_length = int(self.headers.get('Content-Length', 0))
            post_data = None
            if content_length > 0:
                post_data = self.rfile.read(content_length)
            
            # Determine target URL based on request type
            if is_aws_request:
                # For AWS requests, use a configurable base URL (will be set by the frontend)
                if 'X-AWS-API-URL' not in self.headers:
                    raise Exception('X-AWS-API-URL header is required for AWS requests')
                
                base_url = self.headers['X-AWS-API-URL'].rstrip('/')
                api_gateway_url = f'{base_url}{api_path}'
                print(f"[AWS PROXY] Forwarding {self.command} {api_path} to {api_gateway_url}")
            else:
                # For local requests, use Lambda direct invocation instead of API Gateway
                # Map API paths to Lambda function names
                function_name = self.get_lambda_function_name(api_path)
                if function_name:
                    print(f"[LOCAL PROXY] Forwarding {self.command} {api_path} to Lambda function {function_name}")
                    return self.handle_lambda_invocation(function_name, api_path, post_data)
                else:
                    # Fallback to API Gateway for unmapped paths
                    api_gateway_url = f'https://unknown.execute-api.localhost.localstack.cloud:4566{api_path}'
            
            # Prepare headers
            headers = {}
            if post_data:
                headers['Content-Type'] = 'application/json'
            
            # Copy authorization header if present
            if 'Authorization' in self.headers:
                headers['Authorization'] = self.headers['Authorization']
            
            # Create request
            req = urllib.request.Request(
                api_gateway_url,
                data=post_data,
                headers=headers,
                method=self.command
            )
            
            with urllib.request.urlopen(req) as response:
                result = response.read()
                status_code = response.getcode()
                
            # Send response back to browser
            self.send_response(status_code)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(result)
            
        except HTTPError as e:
            # Read error response body
            error_body = e.read() if hasattr(e, 'read') else b'{}'
            
            self.send_response(e.code)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(error_body)
            
        except Exception as e:
            error_response = {
                'errorMessage': f'API Gateway proxy error: {str(e)}',
                'errorType': 'APIGatewayProxyError'
            }
            self.send_response(500)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps(error_response).encode())

    def get_lambda_function_name(self, api_path):
        """Map API paths to Lambda function names"""
        # Map API paths to their corresponding Lambda functions
        path_mappings = {
            '/doctors/basic': 'TelehealthBackend-dev-DoctorBasicInfoLambda9BD-a0dccef0',
            '/doctors/profile': 'TelehealthBackend-dev-DoctorProfileLambda18960-52f588ae',
            '/doctors/services': 'TelehealthBackend-dev-ConsultationServicesLamb-724dc45a',
            '/doctors/availability': 'TelehealthBackend-dev-DoctorAvailabilityLambda-3e5f57eb',
            '/doctors/aggregated': 'TelehealthBackend-dev-DoctorAggregationLambdaF-df99d874',
            '/doctors': 'TelehealthBackend-dev-DoctorsLambda94A0C7B8-30ea8ccb',
            '/patients': 'TelehealthBackend-dev-PatientsLambda',
            '/appointments': 'TelehealthBackend-dev-AppointmentsLambda',
            '/chatbot/message': 'TelehealthBackend-dev-ChatbotLambda',
        }
        
        # Check for exact matches first
        if api_path in path_mappings:
            return path_mappings[api_path]
        
        # Special handling for backward compatibility endpoint /doctors/{doctorId}/complete
        if api_path.startswith('/doctors/') and api_path.endswith('/complete'):
            return 'TelehealthBackend-dev-DoctorAggregationLambdaF-df99d874'
        
        # Check for path patterns with IDs
        for pattern, function_name in path_mappings.items():
            if api_path.startswith(pattern + '/'):
                return function_name
        
        return None

    def handle_lambda_invocation(self, function_name, api_path, post_data):
        """Handle direct Lambda invocation"""
        try:
            # Create API Gateway event structure (v2 format)
            event = {
                'version': '2.0',
                'routeKey': f'{self.command} {api_path}',
                'rawPath': api_path,
                'rawQueryString': self.extract_raw_query_string(),
                'headers': dict(self.headers),
                'queryStringParameters': self.extract_query_parameters(),
                'pathParameters': self.extract_path_parameters(api_path),
                'body': post_data.decode('utf-8') if post_data else None,
                'isBase64Encoded': False,
                'requestContext': {
                    'accountId': '123456789012',
                    'apiId': 'local-api',
                    'domainName': 'localhost',
                    'domainPrefix': 'local',
                    'http': {
                        'method': self.command,
                        'path': api_path,
                        'protocol': 'HTTP/1.1',
                        'sourceIp': '127.0.0.1',
                        'userAgent': self.headers.get('User-Agent', 'curl/7.0')
                    },
                    'requestId': 'local-request-id',
                    'routeKey': f'{self.command} {api_path}',
                    'stage': 'dev',
                    'time': '01/Jan/2023:00:00:00 +0000',
                    'timeEpoch': 1672531200000
                }
            }
            
            # Forward to LocalStack Lambda API
            localstack_url = f'http://localhost:4566/2015-03-31/functions/{function_name}/invocations'
            
            req = urllib.request.Request(
                localstack_url,
                data=json.dumps(event).encode('utf-8'),
                headers={'Content-Type': 'application/json'}
            )
            
            with urllib.request.urlopen(req) as response:
                result = json.loads(response.read().decode('utf-8'))
                
            # Extract response from Lambda result
            if isinstance(result, dict) and 'statusCode' in result:
                status_code = result.get('statusCode', 200)
                headers = result.get('headers', {})
                body = result.get('body', '{}')
                
                # Send response back to browser
                self.send_response(status_code)
                for header_name, header_value in headers.items():
                    self.send_header(header_name, header_value)
                self.end_headers()
                
                if isinstance(body, str):
                    self.wfile.write(body.encode('utf-8'))
                else:
                    self.wfile.write(json.dumps(body).encode('utf-8'))
            else:
                # Fallback for unexpected response format
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps(result).encode('utf-8'))
                
        except HTTPError as e:
            error_response = {
                'errorMessage': f'Lambda invocation failed: {e.code} {e.reason}',
                'errorType': 'LambdaInvocationError'
            }
            self.send_response(e.code)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps(error_response).encode())
            
        except Exception as e:
            error_response = {
                'errorMessage': f'Lambda proxy error: {str(e)}',
                'errorType': 'LambdaProxyError'
            }
            self.send_response(500)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps(error_response).encode())

    def extract_path_parameters(self, api_path):
        """Extract path parameters from the API path"""
        # Simple implementation - can be enhanced for more complex patterns
        path_parts = api_path.strip('/').split('/')
        
        # Handle /doctors/{doctorId}/complete pattern
        if (len(path_parts) >= 3 and 
            path_parts[0] == 'doctors' and 
            path_parts[2] == 'complete'):
            return {'doctorId': path_parts[1]}
        
        # Handle other /doctors/{doctorId} patterns
        if (len(path_parts) >= 2 and 
            path_parts[0] == 'doctors' and 
            path_parts[1] not in ['basic', 'profile', 'services', 'availability', 'aggregated']):
            return {'doctorId': path_parts[1]}
        
        # Handle /doctors/aggregated/{doctorId} pattern
        if (len(path_parts) >= 3 and 
            path_parts[0] == 'doctors' and 
            path_parts[1] == 'aggregated'):
            return {'doctorId': path_parts[2]}
        
        # Generic fallback for paths like /doctors/basic/123
        if len(path_parts) >= 3:
            return {'id': path_parts[-1]}
        
        return None

    def extract_query_parameters(self):
        """Extract query parameters from the request"""
        parsed_url = urllib.parse.urlparse(self.path)
        if parsed_url.query:
            return dict(urllib.parse.parse_qsl(parsed_url.query))
        return None

    def extract_raw_query_string(self):
        """Extract raw query string from the request"""
        parsed_url = urllib.parse.urlparse(self.path)
        return parsed_url.query or ''

def find_available_port(start_port=8080, max_attempts=10):
    """Find an available port starting from start_port"""
    import socket
    
    for port in range(start_port, start_port + max_attempts):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                s.bind(('', port))
                return port
        except OSError:
            continue
    
    raise OSError(f"No available ports found in range {start_port}-{start_port + max_attempts - 1}")

def main():
    # Find an available port
    try:
        PORT = find_available_port()
    except OSError as e:
        print(f"❌ Error: {e}")
        return 1
    
    # Change to the project root directory
    os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    
    try:
        with socketserver.TCPServer(("", PORT), CORSHTTPRequestHandler) as httpd:
            print(f"🚀 API Explorer server running at http://localhost:{PORT}")
            print(f"📁 Serving files from: {os.getcwd()}")
            print(f"🔗 Legacy API Explorer: http://localhost:{PORT}/api-explorer.html")
            print(f"🔗 Normalized Schema: http://localhost:{PORT}/api-explorer-normalized.html")
            print(f"🔗 AWS Production: http://localhost:{PORT}/api-explorer-aws.html")
            print("Press Ctrl+C to stop the server")
            
            try:
                httpd.serve_forever()
            except KeyboardInterrupt:
                print("\n🛑 Server stopped")
                return 0
    except OSError as e:
        if e.errno == 48:  # Address already in use
            print(f"❌ Error: Port {PORT} is already in use")
            print("💡 Try killing any existing processes or wait a moment and try again")
            return 1
        else:
            print(f"❌ Error starting server: {e}")
            return 1

if __name__ == "__main__":
    main()
