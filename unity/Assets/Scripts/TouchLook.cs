using UnityEngine;
using UnityEngine.EventSystems;

/// <summary>The right thumb drags the view round.</summary>
public class TouchLook : MonoBehaviour, IDragHandler, IPointerDownHandler
{
    public void OnPointerDown(PointerEventData e) => GameInput.TouchUsed = true;
    public void OnDrag(PointerEventData e) => GameInput.TouchLook += e.delta * (720f / Mathf.Max(1, Screen.height));
}
