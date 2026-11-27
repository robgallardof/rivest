use crate::domain::{HttpRequest, HttpResponse, HttpTransport};

pub async fn send_request(
    transport: &impl HttpTransport,
    request: HttpRequest,
) -> Result<HttpResponse, String> {
    request.validate()?;
    transport.execute(request).await
}
