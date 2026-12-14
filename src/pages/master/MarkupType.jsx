import React, { useEffect, useState } from "react";
import { Card, Button, Table, Modal, Form, Pagination } from "react-bootstrap";
import Sidebar from "../../components/Sidebar";
import Topbar from "../../components/TopBar";
import axiosInstance from "../../components/AxiosInstance";
import { toast } from "react-hot-toast";
import Swal from "sweetalert2";
import { FaEdit, FaTrash } from "react-icons/fa";
import BackButton from "../../components/BackButton";

// Every hotel search prices a room as the supplier's net rate plus the booking
// agent's markup, read straight off this master row. A value the server cannot
// read as a number (e.g. "6%" or "6,5") makes every agent on that tier be
// quoted our net cost with no markup until it is corrected, so the form refuses
// one here and the server refuses it again. Keep the two rules the same
// (MarkupTypeService.validateMarkup).
const MARKUP_VALUE = /^\d{1,9}(\.\d{1,2})?$/;

// Returns { field, message } for the first problem, or null when the form is
// fine. field is the form control the message belongs under.
const validateMarkupForm = ({ name, markupType, markupValue }) => {
  if (!String(markupType || "").trim())
    return {
      field: "markupType",
      message:
        "Markup Type is required: choose Percentage or Amount. A markup saved without one is charged as a flat amount.",
    };
  if (!String(name || "").trim())
    return { field: "name", message: "Name is required." };
  const value = String(markupValue ?? "").trim();
  if (!value) return { field: "markupValue", message: "Value is required." };
  if (!MARKUP_VALUE.test(value))
    return {
      field: "markupValue",
      message:
        "Value must be a plain number with at most 2 decimals and no % sign, comma, space or minus \u2014 for example 6 or 6.5.",
    };
  if (String(markupType).toLowerCase() === "percent" && Number(value) > 100)
    return {
      field: "markupValue",
      message: "A percentage markup cannot be more than 100.",
    };
  return null;
};

// The server explains exactly what it refused (ErrorResponse.message); show
// that instead of a generic failure.
const serverMessage = (err, fallback) =>
  err?.response?.data?.message || err?.response?.data?.error || fallback;

// Which control a server message belongs under. MarkupTypeService starts each
// of its messages with the field's name; anything else (a network failure, a
// 500) is shown once above the form instead.
const fieldOfMessage = (message = "") => {
  if (message.startsWith("Markup Type is required")) return "markupType";
  if (message.startsWith("Name is required")) return "name";
  if (message.startsWith("Value") || message.startsWith("A percentage"))
    return "markupValue";
  return "";
};

export default function MarkupType() {
  const [items, setItems] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState("");
  const [markupType, setMarkupType] = useState("");
  const [markupValue, setMarkupValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  // The control the error belongs under ("" = the whole form).
  const [errorField, setErrorField] = useState("");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [search] = useState("");
  const [searchTimeout, setSearchTimeout] = useState(null);
  const [searchTerm, setSearchTerm] = useState(null);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setError("");
    setMarkupType("");
    setMarkupValue("");
    setShowModal(true);
  };

  const openEdit = (item) => {
    setShowModal(true);
    setEditing(item);
    setName(item.name);
    setMarkupType(item.markupType);
    setMarkupValue(item.markup);
   
  };

  const handleEdit = async () => {
    if (!editing) return;

    const invalid = validateMarkupForm({ name, markupType, markupValue });
    if (invalid) {
      setError(invalid.message);
      setErrorField(invalid.field);
      toast.error(invalid.message);
      return;
    }

    try {
      setIsLoading(true);
      setError("");
      setErrorField("");
      const editRes = await axiosInstance.put(`/api/markupType/${editing.id}`, {
        name: String(name).trim(),
        markup: String(markupValue).trim(),
        markupType: markupType,
        isType: ""
      });

      console.log("editRes::" , editRes)


      if (editRes.data) {
        toast.success("Markup Type Updated Successfully!");
        // First refresh the list
        await fetchMarkupTypeList(page, search);
        // Then close modal and reset state
        closeModal();
      }
    } catch (error) {
      const message = serverMessage(error, "Failed to update Markup Type");
      setError(message);
      setErrorField(fieldOfMessage(message));
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setEditing(null);
    setName("");
    setMarkupType("");
    setMarkupValue("");
    setError("");
  };

  const fetchMarkupTypeList = async (pageNum = 0, searchTerm = search) => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        page: pageNum.toString(),
        limit: "10",
      });

      if (searchTerm && searchTerm.trim()) {
        params.append("search", searchTerm.trim());
      }

      const res = await axiosInstance.get(
        `/api/markupType?${params.toString()}`
      );

      // Check if response has data and pagination info
      if (res.data && Array.isArray(res.data)) {
        setItems(res.data);
        // Since backend doesn't return totalPages, we'll calculate it based on data length
        // If we get less than 10 items, it's likely the last page
        if (res.data.length < 10) {
          setTotalPages(pageNum + 1);
        } else {
          // If we get exactly 10 items, there might be more pages
          // We'll set a reasonable total or keep the current totalPages
          setTotalPages(Math.max(totalPages, pageNum + 2));
        }

        setPage(pageNum);
      } else {
        setItems([]);
        setTotalPages(0);
        setPage(0);
      }
    } catch (err) {
      toast.error("Failed to load markup types");
      setItems([]);
      setTotalPages(0);
      setPage(0);
    } finally {
      setIsLoading(false);
    }
  };

  const saveMarkupType = async () => {
    const invalid = validateMarkupForm({ name, markupType, markupValue });
    if (invalid) {
      setError(invalid.message);
      setErrorField(invalid.field);
      toast.error(invalid.message);
      return;
    }

    try {
      setIsLoading(true);
      setError("");
      setErrorField("");
      const markupTypePayload = {
        name: `${name}`.trim(),
        markup: `${markupValue}`.trim(),
        markupType: `${markupType}`,
        isType: "",
      };

      const saveRes = await axiosInstance.post(
        "/api/markupType/saveMarkupType",
        markupTypePayload
      );
      if (saveRes.data !== 0) {
        toast.success("Markup Type added Successfully!");
        // First refresh the list
        await fetchMarkupTypeList(page, search);
        // Then close modal
        closeModal();
      }
    } catch (error) {
      const message = serverMessage(error, "Failed to save markuptype data");
      setError(message);
      setErrorField(fieldOfMessage(message));
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMarkupTypeList();
    // Load once on mount: fetchMarkupTypeList is re-created every render, so
    // listing it here would re-run this effect after every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced search effect
  useEffect(() => {
    // Clear previous timeout
    if (searchTimeout) {
      clearTimeout(searchTimeout);
    }

    // Set new timeout for search
    if (search !== "") {
      const timeout = setTimeout(() => {
        fetchMarkupTypeList(0, search);
      }, 500); // 500ms delay
      setSearchTimeout(timeout);
    } else if (search === "") {
      // If search is cleared, fetch all data
      fetchMarkupTypeList(0, "");
    }

    // Cleanup timeout on unmount
    return () => {
      if (searchTimeout) {
        clearTimeout(searchTimeout);
      }
    };
    // Runs only when the search text changes; adding fetchMarkupTypeList or
    // searchTimeout would re-run it on every render / every timeout it sets.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const handleDelete = (item) => {
    Swal.fire({
      titleText: `Are you sure? You want to delete ${item.name}`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "Yes, delete it!",
      customClass: {
        popup: "swal-small",
        title: "swal-small-title",
        htmlContainer: "swal-small-text",
      },
    }).then((result) => {
      if (result.isConfirmed) {
        axiosInstance
          .delete(`/api/markupType/${item.id}`)
          .then(() => {
            toast.success("Markup Type deleted successfully");
            fetchMarkupTypeList(page, search);
          })
          .catch(() => {
            toast.error("Sorry!!Markup Type not deleted");
          });
      }
    });
  };

  return (
    <div className="min-vh-100 bg-light d-flex flex-column">
      <Topbar />
      <div className="d-flex flex-grow-1">
        <Sidebar />
        <main className="flex-grow-1 p-4">
          <Card className="shadow-sm rounded-xl">
            <Card.Header className="d-flex flex-column flex-sm-row gap-2 justify-content-between align-items-stretch align-items-sm-center">
              <span className="d-flex align-items-center gap-2">
                <BackButton fallback="/adminDashboard" />
                <span className="fw-semibold">Markup Type</span>
              </span>
               {/* MarkupType Search */}
               <Form.Group className="hotel-search-bar flex-grow-1 flex-sm-grow-0">
                  <Form.Control
                    type="text"
                    placeholder="Search markuptype..."
                    className="form-control-modern-sm"
                    value={searchTerm}
                    onChange={(e) => {
                      const value = e.target.value;
                      setSearchTerm(value);
                      fetchMarkupTypeList(0, value); // pass value to API
                    }}
                  />
                </Form.Group>
              <Button className="btn-green" onClick={openCreate}>
                + Create
              </Button>
            </Card.Header>
            <Card.Body className="p-0">
              <Table responsive hover striped className="mb-0 align-middle">
                <thead>
                  <tr>
                    <th style={{ width: 100 }}>S/N</th>
                    <th>Name</th>
                    <th>Type</th>
                    <th>Value</th>
                    <th style={{ width: 160 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => (
                    <tr key={item.id}>
                      <td>{index + 1 + page * 10}</td>
                      <td>{item.name}</td>
                      <td>{item.markupType}</td>
                      <td>{item.markup}</td>
                      <td>
                        <div className="d-flex gap-2">
                          <FaEdit
                            className="text-primary"
                            style={{ cursor: "pointer", fontSize: "18px" }}
                            onClick={() => openEdit(item)}
                            title="Edit"
                          />
                          <FaTrash
                            className="text-danger"
                            style={{ cursor: "pointer", fontSize: "18px" }}
                            onClick={() => handleDelete(item)}
                            title="Delete"
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                  {isLoading && (
                    <tr>
                      <td colSpan={3} className="text-center text-muted py-4">
                        <div
                          className="spinner-border spinner-border-sm me-2"
                          role="status"
                        >
                          <span className="visually-hidden">Loading...</span>
                        </div>
                        Loading available markup types...
                      </td>
                    </tr>
                  )}
                  {items.length === 0 && !isLoading && (
                    <tr>
                      <td colSpan={3} className="text-center text-muted py-4">
                        No markup types found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </Table>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="d-flex justify-content-between align-items-center p-3 border-top">
                  <div>
                    <small className="text-muted">
                      Showing {items.length} of {totalPages * 10} markup types.
                    </small>
                  </div>
                  <div>
                    <Pagination className="mb-0">
                      <Pagination.Prev
                        disabled={page === 0}
                        onClick={() => fetchMarkupTypeList(page - 1, search)}
                      />
                      {[...Array(totalPages).keys()].map((num) => (
                        <Pagination.Item
                          key={num}
                          active={num === page}
                          onClick={() => fetchMarkupTypeList(num, search)}
                        >
                          {num + 1}
                        </Pagination.Item>
                      ))}
                      <Pagination.Next
                        disabled={page === totalPages - 1}
                        onClick={() => fetchMarkupTypeList(page + 1, search)}
                      />
                    </Pagination>
                  </div>
                </div>
              )}
            </Card.Body>
          </Card>

          <Modal show={showModal} onHide={closeModal} centered>
            <Modal.Header closeButton={!isLoading}>
              <Modal.Title>
                {editing ? "Update markup Type" : "Create Markup Type"}
              </Modal.Title>
            </Modal.Header>
            <Modal.Body>
              <Form>
                {error && !errorField && (
                  <div className="text-danger small mb-3">{error}</div>
                )}
                <Form.Group className="mb-3">
                  <Form.Label>Markup Type</Form.Label>
                  <Form.Select
                    value={markupType}
                    onChange={(e) => setMarkupType(e.target.value)}
                    isInvalid={!!error && errorField === "markupType"}
                  >
                    <option value="">Please Select..</option>
                    <option value="Percent">Percentage</option>
                    <option value="Amount">Amount</option>
                  </Form.Select>
                  {error && errorField === "markupType" && (
                    <Form.Control.Feedback type="invalid">
                      {error}
                    </Form.Control.Feedback>
                  )}
                </Form.Group>

                <Form.Group className="mb-3">
                  <Form.Label>Name</Form.Label>
                  <Form.Control
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter Markup Type name"
                    autoFocus
                    isInvalid={!!error && errorField === "name"}
                  />
                  {error && errorField === "name" && (
                    <Form.Control.Feedback type="invalid">
                      {error}
                    </Form.Control.Feedback>
                  )}
                </Form.Group>
                <Form.Group className="mb-3">
                  <Form.Label>
                    Value{" "}
                    {String(markupType).toLowerCase() === "percent"
                      ? "(%)"
                      : String(markupType).toLowerCase() === "amount"
                        ? "(AED)"
                        : ""}
                  </Form.Label>
                  <Form.Control
                    value={markupValue}
                    onChange={(e) => setMarkupValue(e.target.value)}
                    placeholder={
                      String(markupType).toLowerCase() === "percent"
                        ? "e.g. 6 for 6%"
                        : "e.g. 50 for AED 50"
                    }
                    inputMode="decimal"
                    autoFocus
                    isInvalid={!!error && errorField === "markupValue"}
                  />
                  {/* Numbers only: the searches read this value as it is
                      stored, and a "%" sign or a comma would leave the whole
                      tier selling at our net cost. */}
                  <Form.Text className="text-muted">
                    Numbers only, no % sign or comma. Changes apply to every
                    agent on this markup from their next search.
                  </Form.Text>
                  {error && errorField === "markupValue" && (
                    <Form.Control.Feedback type="invalid">
                      {error}
                    </Form.Control.Feedback>
                  )}
                </Form.Group>
              </Form>
            </Modal.Body>
            <Modal.Footer>
              <Button
                variant="secondary"
                onClick={closeModal}
                disabled={isLoading}
              >
                Cancel
              </Button>
              <Button
                className="btn-indigo"
                onClick={editing ? handleEdit : saveMarkupType}
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <span
                      className="spinner-border spinner-border-sm me-2"
                      role="status"
                      aria-hidden="true"
                    ></span>
                    {editing ? "Updating..." : "Saving..."}
                  </>
                ) : editing ? (
                  "Update"
                ) : (
                  "Save"
                )}
              </Button>
            </Modal.Footer>
          </Modal>
        </main>
      </div>
    </div>
  );
}
